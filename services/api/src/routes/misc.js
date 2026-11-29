import mongoose from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { Submission, User } from '../models/index.js';
import { audit } from '../lib/audit.js';
import { ah, forbidden, notFound } from '../lib/errors.js';
import { registry } from '../metrics.js';
import { requireAdmin } from '../middleware/index.js';

/** Signed media / heatmap downloads (usable directly in <img src>). */
export function fileRoutes({ storage, signer }) {
  const r = Router();
  r.get(
    '/files/*',
    ah(async (req, res) => {
      const key = req.params[0];
      if (!signer.verify(key, req.query.exp, req.query.sig)) throw forbidden('Invalid or expired link');
      let obj;
      try {
        obj = await storage.get(key);
      } catch {
        throw notFound('File not found (it may have expired)');
      }
      res.set({ 'Content-Type': obj.mime, 'Cache-Control': 'private, max-age=3600', 'Content-Security-Policy': "default-src 'none'" });
      res.send(obj.buffer);
    }),
  );
  return r;
}

const settingsPatch = z.object({
  retentionHours: z.number().int().min(1).max(24 * 90).optional(),
  dedupHours: z.number().int().min(0).max(24 * 30).optional(),
  rateLimits: z
    .object({ free: z.number().int().min(1).max(10000).optional(), pro: z.number().int().min(1).max(10000).optional() })
    .optional(),
});

export function adminRoutes({ settings, queue, inference, auth }) {
  const r = Router();
  r.use(auth, requireAdmin);

  r.get('/settings', ah(async (_req, res) => res.json(await settings.get())));

  r.patch(
    '/settings',
    ah(async (req, res) => {
      const patch = settingsPatch.parse(req.body);
      const updated = await settings.update(patch);
      audit(req, 'settings.update', 'global', patch);
      res.json(updated);
    }),
  );

  r.get(
    '/stats',
    ah(async (_req, res) => {
      const [users, byStatus, byModality, byVerdict, queueStats, inf] = await Promise.all([
        User.estimatedDocumentCount(),
        Submission.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
        Submission.aggregate([{ $group: { _id: '$modality', n: { $sum: 1 } } }]),
        Submission.aggregate([{ $match: { status: 'done' } }, { $group: { _id: '$result.verdict', n: { $sum: 1 } } }]),
        queue.stats(),
        inference.health().catch((e) => ({ status: 'down', error: e.message })),
      ]);
      const obj = (rows) => Object.fromEntries(rows.map((x) => [x._id ?? 'unknown', x.n]));
      res.json({
        users,
        submissions: { byStatus: obj(byStatus), byModality: obj(byModality), byVerdict: obj(byVerdict) },
        queue: { kind: queue.kind, ...queueStats },
        inference: inf,
      });
    }),
  );

  return r;
}

export function healthRoutes({ queue, inference, storage }) {
  const r = Router();
  r.get(
    '/health',
    ah(async (_req, res) => {
      const inf = await inference.health().catch((e) => ({ status: 'down', error: e.message }));
      const db = mongoose.connection.readyState === 1;
      res.status(db ? 200 : 503).json({
        status: db ? 'ok' : 'degraded',
        db,
        queue: queue.kind,
        storage: storage.kind,
        inference: { status: inf.status, mode: inf.mode, text: !!inf.text, image: !!inf.image, errors: inf.errors },
      });
    }),
  );
  r.get(
    '/metrics',
    ah(async (_req, res) => {
      res.set('Content-Type', registry.contentType);
      res.send(await registry.metrics());
    }),
  );
  return r;
}
