import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const int = (v, d) => (v === undefined || v === '' ? d : Number.parseInt(v, 10));
const list = (v, d) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : d);
const pem = (v) => (v ? v.replace(/\\n/g, '\n') : '');

export function loadConfig(env = process.env) {
  return {
    env: env.NODE_ENV || 'development',
    logLevel: env.LOG_LEVEL || 'info',
    port: int(env.PORT, 4000),
    mongoUrl: env.MONGO_URL || '',
    redisUrl: env.REDIS_URL || '',
    inferenceUrl: (env.INFERENCE_URL || 'http://localhost:5000').replace(/\/$/, ''),
    inferenceTimeoutMs: int(env.INFERENCE_TIMEOUT_MS, 60000),
    internalToken: env.INTERNAL_TOKEN || '',
    enabledModalities: list(env.ENABLED_MODALITIES, ['text', 'image']),
    syncWaitMs: int(env.SYNC_WAIT_MS, 2500),
    maxUploadBytes: int(env.MAX_UPLOAD_MB, 25) * 1024 * 1024,
    maxTextChars: int(env.MAX_TEXT_CHARS, 100000),
    storage: {
      driver: env.STORAGE_DRIVER || 'local',
      dir: path.resolve(root, env.STORAGE_DIR || '../../data/media'),
      s3: {
        endpoint: env.S3_ENDPOINT || '',
        region: env.S3_REGION || 'us-east-1',
        bucket: env.S3_BUCKET || 'aidetect',
        accessKeyId: env.S3_ACCESS_KEY || '',
        secretAccessKey: env.S3_SECRET_KEY || '',
      },
    },
    jwt: {
      keyDir: path.resolve(root, env.JWT_KEY_DIR || '.keys'),
      privateKey: pem(env.JWT_PRIVATE_KEY),
      publicKey: pem(env.JWT_PUBLIC_KEY),
      accessTtl: env.JWT_ACCESS_TTL || '1h',
      refreshTtl: env.JWT_REFRESH_TTL || '7d',
      issuer: 'ai-detect',
    },
    adminEmails: list(env.ADMIN_EMAILS, []).map((e) => e.toLowerCase()),
    firstUserAdmin: (env.FIRST_USER_ADMIN ?? 'true') === 'true',
    corsOrigins: list(env.CORS_ORIGINS, ['http://localhost:5173']),
    safeBrowsingKey: env.GOOGLE_SAFE_BROWSING_KEY || '',
    worker: {
      concurrency: int(env.WORKER_CONCURRENCY, 4),
      attempts: int(env.JOB_ATTEMPTS, 3),
      backoffMs: int(env.JOB_BACKOFF_MS, 2000),
    },
    defaults: {
      retentionHours: int(env.RETENTION_HOURS, 72),
      dedupHours: int(env.DEDUP_HOURS, 24),
      rateLimits: { free: int(env.RATE_FREE_PER_MIN, 30), pro: int(env.RATE_PRO_PER_MIN, 120) },
    },
  };
}
