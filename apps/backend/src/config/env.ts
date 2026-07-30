import { z } from 'zod';

/**
 * Central, validated view of the environment. Import this instead of reading
 * `process.env` directly so a missing/typo'd variable fails at boot rather
 * than halfway through a user's poster generation.
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  // Public base URL of this API, used to build absolute URLs for stored files
  // and to hand reference images to providers that fetch by URL.
  PUBLIC_BASE_URL: z.string().default('http://localhost:3001'),

  // Which provider handles poster generation. `mock` needs no API key and is
  // the default so a fresh clone runs end-to-end without spending money.
  IMAGE_PROVIDER: z.enum(['gemini', 'openai', 'mock']).default('mock'),

  GEMINI_API_KEY: z.string().optional(),
  // Nano Banana Pro. Overridable because Google renames image models often.
  GEMINI_IMAGE_MODEL: z.string().default('gemini-3-pro-image-preview'),

  OPENAI_API_KEY: z.string().optional(),
  OPENAI_IMAGE_MODEL: z.string().default('gpt-image-2'),
  OPENAI_IMAGE_QUALITY: z.enum(['low', 'medium', 'high']).default('high'),

  // Absent => jobs run inline in the API process (fine for dev, not for load).
  REDIS_URL: z.string().optional(),
  GENERATION_CONCURRENCY: z.coerce.number().default(3),
  GENERATION_MAX_ATTEMPTS: z.coerce.number().default(3),
  // Run the queue worker inside the API process. Set false in production to
  // scale Chromium rendering independently of HTTP traffic.
  RUN_WORKER_IN_API: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  STORAGE_DRIVER: z.enum(['local']).default('local'),
  UPLOAD_DIR: z.string().default('uploads'),

  // Cutouts for customer product photos in composite templates.
  BACKGROUND_REMOVAL: z.enum(['none', 'photoroom']).default('none'),
  PHOTOROOM_API_KEY: z.string().optional(),

  // Renders above the layout spec's nominal canvas size, for print output.
  RENDER_SCALE: z.coerce.number().min(1).max(4).default(1),
  // Point at a system Chromium (e.g. /usr/bin/chromium in a slim Docker image)
  // instead of the copy Playwright downloads. Empty => Playwright's own build.
  CHROMIUM_EXECUTABLE_PATH: z.string().optional(),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

export const env = parsed.data;

/** True when the selected provider has the credentials it needs. */
export function providerIsConfigured(): boolean {
  switch (env.IMAGE_PROVIDER) {
    case 'gemini':
      return Boolean(env.GEMINI_API_KEY);
    case 'openai':
      return Boolean(env.OPENAI_API_KEY);
    case 'mock':
      return true;
  }
}
