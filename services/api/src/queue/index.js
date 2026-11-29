export const QUEUE_NAME = 'detect-fast';
export const DLQ_NAME = 'detect-dead-letter';

/**
 * Queue facade used by the API:
 *   enqueue(id)        add a job (jobId = submission id, so duplicates are ignored)
 *   waitFor(id, ms)    resolves true when the job settles within ms, else false
 * BullMQ + Redis when REDIS_URL is set; otherwise an in-process queue (dev).
 */
export async function createQueue(config, { processor, log }) {
  return config.redisUrl ? createBullQueue(config, log) : createInlineQueue(config.worker, processor, log);
}

function waiterRegistry() {
  const waiters = new Map();
  return {
    add(id, ms) {
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          remove();
          resolve(false);
        }, ms);
        const fn = () => {
          clearTimeout(timer);
          resolve(true);
        };
        const list = waiters.get(id) || [];
        list.push(fn);
        waiters.set(id, list);
        function remove() {
          const l = (waiters.get(id) || []).filter((f) => f !== fn);
          if (l.length) waiters.set(id, l);
          else waiters.delete(id);
        }
      });
    },
    settle(id) {
      (waiters.get(id) || []).forEach((fn) => fn());
      waiters.delete(id);
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createInlineQueue({ concurrency, attempts, backoffMs }, processor, log) {
  const waiters = waiterRegistry();
  const pending = [];
  let active = 0;

  async function run(id) {
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        await processor.process(id);
        return;
      } catch (err) {
        const last = attempt === attempts || err.retryable === false;
        log?.warn({ submissionId: id, attempt, err: err.message }, 'job attempt failed');
        if (last) {
          await processor.fail(id, err);
          return;
        }
        await sleep(backoffMs * 2 ** (attempt - 1));
      }
    }
  }

  function pump() {
    while (active < concurrency && pending.length) {
      const id = pending.shift();
      active += 1;
      run(id)
        .catch((err) => log?.error({ err }, 'inline job crashed'))
        .finally(() => {
          active -= 1;
          waiters.settle(id);
          pump();
        });
    }
  }

  return {
    kind: 'inline',
    async enqueue(id) {
      pending.push(String(id));
      pump();
    },
    waitFor: (id, ms) => waiters.add(String(id), ms),
    async stats() {
      return { active, waiting: pending.length };
    },
    async close() {},
  };
}

async function createBullQueue(config, log) {
  const { Queue, QueueEvents } = await import('bullmq');
  const { Redis } = await import('ioredis');
  const connection = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue(QUEUE_NAME, { connection });
  const events = new QueueEvents(QUEUE_NAME, { connection: connection.duplicate() });
  const waiters = waiterRegistry();
  events.on('completed', ({ jobId }) => waiters.settle(jobId));
  events.on('failed', ({ jobId }) => waiters.settle(jobId));
  await events.waitUntilReady();
  log?.info('BullMQ queue connected');

  return {
    kind: 'bullmq',
    connection,
    async enqueue(id) {
      await queue.add(
        'detect',
        { submissionId: String(id) },
        {
          jobId: String(id),
          attempts: config.worker.attempts,
          backoff: { type: 'exponential', delay: config.worker.backoffMs },
          removeOnComplete: { count: 1000 },
          removeOnFail: { count: 5000 },
        },
      );
    },
    waitFor: (id, ms) => waiters.add(String(id), ms),
    stats: () => queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed'),
    async close() {
      await events.close();
      await queue.close();
      await connection.quit();
    },
  };
}
