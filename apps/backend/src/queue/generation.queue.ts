import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env';
import { markGenerationFailed, processGeneration } from '../services/generation.service';

export const GENERATION_QUEUE = 'poster-generation';

interface GenerationJobData {
  generationId: string;
}

let connection: IORedis | undefined;
let queue: Queue<GenerationJobData> | undefined;

function getConnection(): IORedis {
  if (!connection) {
    // BullMQ blocks on commands, so retries must be unlimited rather than
    // erroring out the moment Redis blips.
    connection = new IORedis(env.REDIS_URL!, { maxRetriesPerRequest: null });
    connection.on('error', (err) => console.error('Redis error:', err.message));
  }
  return connection;
}

function getQueue(): Queue<GenerationJobData> {
  if (!queue) {
    queue = new Queue<GenerationJobData>(GENERATION_QUEUE, {
      connection: getConnection(),
      defaultJobOptions: {
        attempts: env.GENERATION_MAX_ATTEMPTS,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { age: 3600, count: 1000 },
        removeOnFail: { age: 86400 },
      },
    });
  }
  return queue;
}

export function queueingEnabled(): boolean {
  return Boolean(env.REDIS_URL);
}

/**
 * Runs a generation without Redis, for local development.
 *
 * Deliberately fire-and-forget: the HTTP response must not wait on a 10–30s
 * image call. Retries are sequential with the same backoff shape the queue
 * uses, so behaviour matches production closely enough to develop against.
 */
function runInline(generationId: string): void {
  void (async () => {
    for (let attempt = 1; attempt <= env.GENERATION_MAX_ATTEMPTS; attempt++) {
      try {
        await processGeneration(generationId);
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`Generation ${generationId} attempt ${attempt} failed:`, message);

        if (attempt === env.GENERATION_MAX_ATTEMPTS) {
          await markGenerationFailed(generationId, message).catch(() => undefined);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000 * 2 ** (attempt - 1)));
      }
    }
  })();
}

/** Schedules a generation. Returns once it is queued, not once it is done. */
export async function enqueueGeneration(generationId: string): Promise<void> {
  if (!queueingEnabled()) {
    runInline(generationId);
    return;
  }
  await getQueue().add('generate', { generationId }, { jobId: generationId });
}

/**
 * Starts the worker in the current process. Run it inside the API for small
 * deployments, or as its own process (`npm run worker`) to scale rendering
 * independently of HTTP traffic.
 */
export function startGenerationWorker(): Worker<GenerationJobData> | undefined {
  if (!queueingEnabled()) {
    console.log('ℹ️  REDIS_URL not set — generations run inline in the API process.');
    return undefined;
  }

  const worker = new Worker<GenerationJobData>(
    GENERATION_QUEUE,
    async (job: Job<GenerationJobData>) => processGeneration(job.data.generationId),
    { connection: getConnection(), concurrency: env.GENERATION_CONCURRENCY },
  );

  worker.on('failed', async (job, err) => {
    if (!job) return;
    // Only give up once BullMQ has spent every attempt.
    if (job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await markGenerationFailed(job.data.generationId, err.message).catch(() => undefined);
    }
  });

  worker.on('error', (err) => console.error('Generation worker error:', err.message));

  console.log(`👷 Generation worker started (concurrency ${env.GENERATION_CONCURRENCY})`);
  return worker;
}

export async function closeQueue(): Promise<void> {
  await queue?.close();
  connection?.disconnect();
  queue = undefined;
  connection = undefined;
}
