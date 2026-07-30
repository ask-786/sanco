import 'dotenv/config';
import { closeQueue, queueingEnabled, startGenerationWorker } from './generation.queue';
import { closeBrowser } from '../services/render/browser';
import { prisma } from '../db/prisma';

/**
 * Standalone worker process.
 *
 * Rendering is CPU- and memory-heavy (Chromium) and image calls are slow, so
 * in production this runs separately from the API and scales on its own.
 */
if (!queueingEnabled()) {
  console.error('❌ REDIS_URL is not set. The standalone worker needs Redis; start it with `docker compose up -d`.');
  process.exit(1);
}

const worker = startGenerationWorker();

async function shutdown(signal: string) {
  console.log(`\n${signal} received — finishing in-flight jobs…`);
  // Closing the worker waits for active jobs, so nothing is lost mid-render.
  await worker?.close();
  await Promise.allSettled([closeBrowser(), closeQueue(), prisma.$disconnect()]);
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
