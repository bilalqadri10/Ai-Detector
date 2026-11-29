import multer from 'multer';
import { RateLimiterMemory, RateLimiterRedis } from 'rate-limiter-flexible';
import { ZodError } from 'zod';
import { ApiKey, User } from '../models/index.js';
import { sha256 } from '../lib/crypto.js';
import { AppError, forbidden, unauthorized } from '../lib/errors.js';

/** Accepts `Authorization: Bearer <JWT>` (web app) or `X-API-Key` (extension / scripts). */
export function authenticate({ tokens }) {
  return async (req, _res, next) => {
    try {
      const header = req.get('authorization');
      const apiKey = req.get('x-api-key');
      if (header?.startsWith('Bearer ')) {
        const p = tokens.verify(header.slice(7), 'access');
        req.user = { id: p.sub, role: p.role, tier: p.tier, via: 'jwt' };
        return next();
      }
      if (apiKey) {
        const key = await ApiKey.findOne({ keyHash: sha256(apiKey), revokedAt: null });
        const user = key && (await User.findById(key.userId));
        if (!user) throw unauthorized('Invalid API key');
        ApiKey.updateOne({ _id: key._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
        req.user = { id: user.id, role: user.role, tier: user.tier, via: 'api_key', keyId: key.id };
        return next();
      }
      throw unauthorized();
    } catch (err) {
      next(err);
    }
  };
}

export const requireAdmin = (req, _res, next) => (req.user?.role === 'admin' ? next() : next(forbidden('Admin only')));

/** Per-user, per-tier limit (requests / minute) read from admin settings. */
export function rateLimit({ redis, settings }) {
  const limiters = new Map();
  const limiterFor = (tier, points) => {
    const id = `${tier}:${points}`;
    if (!limiters.has(id)) {
      const opts = { keyPrefix: `rl:${tier}:${points}`, points, duration: 60 };
      limiters.set(id, redis ? new RateLimiterRedis({ storeClient: redis, ...opts }) : new RateLimiterMemory(opts));
    }
    return limiters.get(id);
  };
  return async (req, res, next) => {
    let points;
    try {
      const { rateLimits } = await settings.get();
      const tier = req.user?.tier || 'free';
      points = rateLimits[tier] ?? rateLimits.free;
      const r = await limiterFor(tier, points).consume(req.user.id);
      res.set('X-RateLimit-Limit', String(points));
      res.set('X-RateLimit-Remaining', String(r.remainingPoints));
      next();
    } catch (r) {
      if (r instanceof Error) return next(r);
      res.set('Retry-After', String(Math.ceil(r.msBeforeNext / 1000)));
      next(new AppError(429, 'rate_limited', `Rate limit of ${points} requests/minute exceeded`));
    }
  };
}

export const upload = (maxBytes) =>
  multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1, fields: 10 } }).single('file');

export function errorHandler(log) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: { code: 'validation_error', message: 'Invalid request', details: err.issues } });
    }
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: { code: err.code.toLowerCase(), message: err.message } });
    }
    if (err.type === 'entity.too.large') return res.status(413).json({ error: { code: 'payload_too_large', message: 'Body too large' } });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'bad_json', message: 'Malformed JSON body' } });
    if (err instanceof AppError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    }
    (req.log || log).error({ err }, 'unhandled error');
    return res.status(500).json({ error: { code: 'internal', message: 'Internal server error' } });
  };
}
