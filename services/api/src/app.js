import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { notFound } from './lib/errors.js';
import { authenticate, errorHandler, rateLimit, upload } from './middleware/index.js';
import { authRoutes } from './routes/auth.js';
import { detectRoutes } from './routes/detect.js';
import { keyRoutes } from './routes/keys.js';
import { adminRoutes, fileRoutes, healthRoutes } from './routes/misc.js';
import { submissionRoutes } from './routes/submissions.js';

/**
 * deps: { config, log, storage, tokens, signer, settings, queue, inference, redis }
 */
export function createApp(deps) {
  const { config, log } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: config.corsOrigins, exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Retry-After'] }));
  app.use(pinoHttp({ logger: log, autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/metrics' } }));
  app.use(express.json({ limit: '1mb' }));

  const auth = authenticate(deps);
  const limiter = rateLimit(deps);
  const uploadMw = upload(config.maxUploadBytes);
  const ctx = { ...deps, auth, limiter, uploadMw };

  app.use(healthRoutes(ctx));
  app.use('/v1/auth', authRoutes(ctx));
  app.use('/v1/keys', keyRoutes(ctx));
  app.use('/v1/admin', adminRoutes(ctx));
  app.use('/v1', detectRoutes(ctx));
  app.use('/v1', submissionRoutes(ctx));
  app.use('/v1', fileRoutes(ctx));

  app.use((_req, _res, next) => next(notFound('Route not found')));
  app.use(errorHandler(log));
  return app;
}
