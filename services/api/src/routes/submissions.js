import mongoose from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { Submission } from '../models/index.js';
import { audit } from '../lib/audit.js';
import { ah, notFound } from '../lib/errors.js';
import { serializeSubmission } from '../lib/serialize.js';

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
  modality: z.enum(['text', 'image', 'video']).optional(),
  verdict: z.enum(['real', 'ai_generated', 'manipulated', 'uncertain']).optional(),
  status: z.enum(['queued', 'processing', 'done', 'failed']).optional(),
});

export function submissionRoutes({ signer, auth }) {
  const r = Router();

  async function load(req) {
    if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Submission not found');
    const filter = { _id: req.params.id };
    if (req.user.role !== 'admin') filter.userId = req.user.id;
    const sub = await Submission.findOne(filter);
    if (!sub) throw notFound('Submission not found');
    return sub;
  }

  r.get(
    '/submissions',
    auth,
    ah(async (req, res) => {
      const q = listQuery.parse(req.query);
      const filter = { userId: req.user.id };
      if (q.modality) filter.modality = q.modality;
      if (q.verdict) filter['result.verdict'] = q.verdict;
      if (q.status) filter.status = q.status;
      if (q.cursor && mongoose.isValidObjectId(q.cursor)) filter._id = { $lt: q.cursor };
      const docs = await Submission.find(filter).sort({ _id: -1 }).limit(q.limit + 1).select('-text -result.evidence');
      const page = docs.slice(0, q.limit);
      // list view needs a text preview: fetch just the first characters
      const ids = page.filter((d) => d.modality === 'text').map((d) => d._id);
      const previews = new Map(
        (await Submission.find({ _id: { $in: ids } }, { text: { $substrCP: ['$text', 0, 160] } }).lean()).map((d) => [String(d._id), d.text]),
      );
      res.json({
        items: page.map((d) => {
          const out = serializeSubmission(d, signer);
          if (d.modality === 'text') out.preview = previews.get(String(d._id)) || '';
          return out;
        }),
        nextCursor: docs.length > q.limit ? String(page[page.length - 1]._id) : null,
      });
    }),
  );

  r.get(
    '/submissions/:id',
    auth,
    ah(async (req, res) => res.json(serializeSubmission(await load(req), signer, { detail: true }))),
  );

  // Lightweight status endpoint for polling clients.
  r.get(
    '/jobs/:id',
    auth,
    ah(async (req, res) => {
      const sub = await load(req);
      const s = serializeSubmission(sub, signer, { detail: true });
      res.json({ id: s.id, status: s.status, error: s.error, result: s.status === 'done' ? s.result : null });
    }),
  );

  r.delete(
    '/submissions/:id',
    auth,
    ah(async (req, res) => {
      const sub = await load(req);
      await sub.deleteOne();
      audit(req, 'submission.delete', sub.id);
      res.status(204).end();
    }),
  );

  return r;
}
