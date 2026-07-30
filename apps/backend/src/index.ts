import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';

import authRoutes from './routes/auth.routes';
import businessRoutes from './routes/business.routes';
import templateRoutes from './routes/template.routes';
import generationRoutes from './routes/generation.routes';
import adminRoutes from './routes/admin.routes';
import { errorHandler, notFound } from './middleware/errorHandler';
import { env, providerIsConfigured } from './config/env';
import { closeQueue, startGenerationWorker } from './queue/generation.queue';
import { closeBrowser } from './services/render/browser';
import { prisma } from './db/prisma';

const app = express();
const PORT = env.PORT;

// Middleware
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static uploads
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/business', businessRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/generations', generationRoutes);
app.use('/api/admin', adminRoutes);

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    imageProvider: env.IMAGE_PROVIDER,
    providerConfigured: providerIsConfigured(),
    queue: env.REDIS_URL ? 'redis' : 'inline',
  });
});

// Error handling
app.use(notFound);
app.use(errorHandler);

const server = app.listen(PORT, () => {
  console.log(`🚀 Sanco API running at http://localhost:${PORT}`);
  console.log(`   Environment: ${env.NODE_ENV}`);
  console.log(`   Generative provider: ${env.IMAGE_PROVIDER}${providerIsConfigured() ? '' : ' (no API key — falling back to mock)'}`);
});

// For small deployments the worker runs alongside the API. Scale rendering
// separately by unsetting this and running `npm run worker` on its own box.
const worker = env.RUN_WORKER_IN_API ? startGenerationWorker() : undefined;

async function shutdown(signal: string) {
  console.log(`\n${signal} received — shutting down…`);
  server.close();
  await worker?.close();
  await Promise.allSettled([closeBrowser(), closeQueue(), prisma.$disconnect()]);
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

export default app;
