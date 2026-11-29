import pino from 'pino';
import { loadConfig } from './config.js';
import { connectDb } from './db.js';
import { createInferenceClient } from './lib/inference.js';
import { createSettingsService } from './lib/settings.js';
import { createProcessor } from './processor.js';
import { createStorage } from './storage/index.js';
import './models/index.js';

/** Shared startup for the API and worker processes. */
export async function bootstrap(overrides = {}) {
  const config = overrides.config || loadConfig();
  const log = overrides.log || pino({ level: config.logLevel, base: { svc: overrides.service || 'api' } });
  await connectDb(config, log);
  const storage = overrides.storage || createStorage(config.storage);
  await storage.init();
  const inference =
    overrides.inference ||
    createInferenceClient({ baseUrl: config.inferenceUrl, timeoutMs: config.inferenceTimeoutMs, token: config.internalToken });
  const settings = createSettingsService(config.defaults);
  const processor = createProcessor({ storage, inference, log });
  return { config, log, storage, inference, settings, processor };
}
