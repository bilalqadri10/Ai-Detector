import { Queue, UnrecoverableError, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { bootstrap } from './bootstrap.js';
import { disconnectDb } from './db.js';
import { DLQ_NAME, QUEUE_NAME } from './queue/index.js';
import { startRetentionSweeper } from './retention.js';

const { config, log, processor, storage, settings } = await bootstrap({ service: 'worker' });
if (!config.redisUrl) {
  log.error('REDIS_URL is required for the standalone worker (in lite mode the API runs jobs in-process)');
  process.exit(1);
}

const connection = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
const dlq = new Queue(DLQ_NAME, { connection });

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    try {
      await processor.process(job.data.submissionId);
    } catch (err) {
      if (err.retryable === false) throw new UnrecoverableError(err.message);
      throw err;
    }
  },
  { connection: connection.duplicate(), concurrency: config.worker.concurrency },
);

worker.on('failed', async (job, err) => {
  if (!job) return;
  const exhausted = err?.name === 'UnrecoverableError' || job.attemptsMade >= (job.opts.attempts || 1);
  if (!exhausted) {
    log.warn({ submissionId: job.data.submissionId, attempt: job.attemptsMade, err: err.message }, 'job attempt failed, will retry');
    return;
  }
  await processor.fail(job.data.submissionId, err);
  await dlq.add('dead', { submissionId: job.data.submissionId, error: err.message, failedAt: new Date().toISOString() });
});
worker.on('error', (err) => log.error({ err }, 'worker error'));

const sweeper = startRetentionSweeper({ storage, settings, log });
log.info({ queue: QUEUE_NAME, concurrency: config.worker.concurrency }, 'worker started');

async function shutdown(signal) {
  log.info({ signal }, 'worker shutting down');
  sweeper.stop();
  await worker.close();
  await dlq.close();
  await connection.quit();
  await disconnectDb();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
