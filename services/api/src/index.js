import { createApp } from './app.js';
import { bootstrap } from './bootstrap.js';
import { disconnectDb } from './db.js';
import { createSigner, createTokenService, loadJwtKeys, sha256 } from './lib/crypto.js';
import { createQueue } from './queue/index.js';
import { startRetentionSweeper } from './retention.js';

const base = await bootstrap({ service: 'api' });
const { config, log, processor, storage, settings } = base;

const keys = loadJwtKeys(config.jwt, log);
const tokens = createTokenService(keys, config.jwt);
const signer = createSigner(sha256(`files:${keys.privateKey}`));
const queue = await createQueue(config, { processor, log });
const redis = queue.kind === 'bullmq' ? queue.connection : null;

const app = createApp({ ...base, tokens, signer, queue, redis });
const server = app.listen(config.port, () =>
  log.info({ port: config.port, queue: queue.kind, storage: storage.kind, inference: config.inferenceUrl }, 'API listening'),
);

// In lite mode there is no separate worker process, so sweep media here.
const sweeper = queue.kind === 'inline' ? startRetentionSweeper({ storage, settings, log }) : null;
if (queue.kind === 'inline') log.warn('REDIS_URL not set: jobs run in-process (dev only; start src/worker.js with Redis in production)');

async function shutdown(signal) {
  log.info({ signal }, 'shutting down');
  sweeper?.stop();
  server.close();
  await queue.close();
  await disconnectDb();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
