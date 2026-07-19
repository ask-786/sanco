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

### 1. Start the database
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
| POST | `/api/generations` | ✅ | Create generation (multipart) |
| GET | `/api/generations` | ✅ | My generations |
| GET | `/api/generations/:id` | ✅ | Generation detail |

## User Flow

1. **Register / Login**
2. **Onboarding** — pick business category + enter business name
3. **Browse Templates** — filtered by category
4. **Customise Poster** — fill in configurable fields (text, color, image upload)
5. **Generate** — prompt is resolved and sent to AI provider
6. **Download** — get your branded poster

## Themes

Light / Dark / System — toggle in the navbar. Preference persisted in localStorage.

## Adding an AI Provider

In `apps/backend/src/controllers/generation.controller.ts`, replace `simulateGeneration()` with your AI call (OpenAI DALL-E, Stability AI, etc.). Add your API keys to `.env`.
