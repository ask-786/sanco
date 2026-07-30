# Sanco — AI Poster Generation Platform

> Replace your graphic designer with AI. Generate stunning, branded posters in seconds.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + Vite + TypeScript + Shadcn UI (Radix) + Tailwind v4 |
| Backend | Node.js + Express + TypeScript + Prisma ORM |
| Database | PostgreSQL (via Docker) |
| State | Zustand + TanStack Query |
| Auth | JWT (bcrypt passwords) |

## Project Structure

```
sanco/
├── apps/
│   ├── frontend/          # React + Vite SPA
│   │   └── src/
│   │       ├── api/       # Axios API modules (auth, business, templates, generations)
│   │       ├── components/# Shadcn UI components + Navbar + Toaster
│   │       ├── hooks/     # useToast
│   │       ├── lib/       # Axios instance, cn utility
│   │       ├── pages/     # Login, Register, Onboarding, Dashboard, Templates, Generations
│   │       ├── store/     # Zustand stores (auth, theme)
│   │       └── types/     # Shared TypeScript types
│   └── backend/           # Express API
│       ├── src/
│       │   ├── controllers/  # auth, business, template, generation
│       │   ├── middleware/   # JWT auth, error handler
│       │   ├── routes/       # Express routers
│       │   ├── db/           # Prisma client + seed
│       │   └── types/        # Backend types
│       └── prisma/
│           └── schema.prisma # DB schema
└── docker-compose.yml     # PostgreSQL container
```

## Quick Start

### 1. Start PostgreSQL + Redis
```bash
docker compose up -d
```

### 2. Install dependencies
```bash
npm install
```

### 3. Run migrations & seed
```bash
npm run db:migrate      # Create tables
npm run db:seed         # Seed categories + templates
```

### 4. Start both servers
```bash
npm run dev
```

- **Frontend**: http://localhost:5173  
- **Backend API**: http://localhost:3001  
- **Prisma Studio**: `npm run db:studio`

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/register` | — | Register |
| POST | `/api/auth/login` | — | Login |
| GET | `/api/auth/me` | ✅ | Current user |
| GET | `/api/business/categories` | — | List categories |
| PUT | `/api/business/profile` | ✅ | Save business profile |
| GET | `/api/templates` | — | List templates (filter by `categoryId`) |
| GET | `/api/templates/:id` | — | Template detail |
| POST | `/api/generations` | ✅ | Queue a generation (multipart) → **202** |
| GET | `/api/generations` | ✅ | My generations |
| GET | `/api/generations/:id` | ✅ | Generation detail (poll for status) |
| POST | `/api/generations/:id/retry` | ✅ | Re-queue a failed generation |

## User Flow

1. **Register / Login**
2. **Onboarding** — pick business category + enter business name
3. **Browse Templates** — filtered by category
4. **Customise Poster** — fill in configurable fields (text, color, image upload)
5. **Generate** — job is queued; the detail page polls until it's ready
6. **Download** — get your branded poster

## Themes

Light / Dark / System — toggle in the navbar. Preference persisted in localStorage.

## How posters get made

Every template declares a `renderMode`, and both paths sit behind the same
`ImageProvider` interface in `apps/backend/src/services/ai/`.

### `COMPOSITE` — designer plates + slots (default)

The designer uploads **plates** (background artwork, and optionally a
foreground layer for frames/ribbons that sit *in front of* a product photo).
On top of those, the admin defines **slots**: boxes with a kind (`text`,
`image`, `logo`, `shape`), geometry, and styling.

Slots are the single source of truth — `configurableFields` is derived from
them, so the customer form and the renderer can never drift apart.

- Boxes are fractions of the canvas (0–1), so one template renders at print,
  feed and story sizes without re-authoring.
- Text is drawn by Chromium with real fonts, so **prices and phone numbers are
  exact by construction**, not accurate ~94% of the time.
- Font sizes auto-fit: a slot binary-searches between `size` and `minSize`
  until the text fits its box within `maxLines`, so "Joe's" and "Sri Lakshmi
  Vegetarian Family Restaurant" both land correctly.
- Colours can bind to the customer's brand kit via `@brand.primary` /
  `@brand.secondary`.
- Cost per poster is effectively zero.

**Optional product photos** use alternate plates: the designer supplies a
`withProduct` and a `withoutProduct` plate set, and slots listed in
`slotsHiddenWithoutProduct` are dropped when no photo is supplied.

The spec's shape lives in `apps/backend/src/services/render/layout.ts`.
Run `npm run render:check --workspace=apps/backend` to render a sample poster
in both states after touching the renderer.

Drop `.woff2` files into `apps/backend/assets/fonts/` (e.g. `Poppins-Bold.woff2`
— family and weight are read from the filename) for consistent typography.
Without them the renderer falls back to system fonts.

### `GENERATIVE` — artwork from a prompt

`basePrompt` is resolved against the customer's values and sent to an image
model, along with the template artwork and product photo as reference images.
Useful for one-off concepts and for generating new plates at design time.

| Provider | `IMAGE_PROVIDER` | Notes |
|----------|------------------|-------|
| Google Gemini 3 Pro Image (Nano Banana Pro) | `gemini` | Best at blending a template plate with a product photo while preserving the product. ~$0.134/image. |
| OpenAI GPT Image 2 | `openai` | Stronger scene composition; quality tiers from ~$0.006 to ~$0.21/image. |
| Local mock | `mock` | Default. No API key, renders a placeholder poster so the pipeline runs end to end. |

Add keys to `.env` (see `.env.example`). A provider selected without its key
falls back to the mock renderer rather than failing every generation.

## Generation is asynchronous

`POST /api/generations` returns **202** immediately and the job runs on a
worker; the client polls `GET /api/generations/:id`. With `REDIS_URL` set,
jobs go through BullMQ with exponential-backoff retries. Without it they run
inline in the API process — fine for development, but it serialises renders.

For production, set `RUN_WORKER_IN_API=false` and run the worker separately:

```bash
npm run worker
```

## Admin: authoring templates

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/admin/plates` | Upload a plate; returns URL + dimensions |
| GET | `/api/admin/templates` | List all templates |
| POST | `/api/admin/templates` | Create from a layout spec |
| PUT | `/api/admin/templates/:id` | Update |
| DELETE | `/api/admin/templates/:id` | Deactivate (soft — preserves history) |
| POST | `/api/admin/templates/preview` | Render a spec with sample data, returns PNG |

`/templates/preview` is what makes a visual slot editor practical: it renders
the real thing — real fonts, real auto-fit, real plate compositing — while the
designer drags boxes, instead of an approximation.

Plates must be exported **with the text removed**. The designer's fully
composed version (with sample text) becomes `thumbnailUrl` for the gallery.

## Deployment notes

Composite rendering needs Chromium. Set `CHROMIUM_EXECUTABLE_PATH` to use a
system build (e.g. `/usr/bin/chromium` in a slim image) instead of the copy
Playwright downloads. Set `RENDER_SCALE=2` for print-resolution output.
