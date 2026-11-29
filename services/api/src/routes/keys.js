import { Router } from 'express';
import { z } from 'zod';
import { ApiKey } from '../models/index.js';
import { audit } from '../lib/audit.js';
import { newApiKey } from '../lib/crypto.js';
import { ah, badRequest, notFound } from '../lib/errors.js';

const MAX_ACTIVE_KEYS = 10;

export function keyRoutes({ auth }) {
  const r = Router();
  r.use(auth);

  r.get(
    '/',
    ah(async (req, res) => {
      const keys = await ApiKey.find({ userId: req.user.id }).sort({ createdAt: -1 });
      res.json({ items: keys.map((k) => k.toPublic()) });
    }),
  );

  r.post(
    '/',
    ah(async (req, res) => {
      const { name } = z.object({ name: z.string().trim().min(1).max(60) }).parse(req.body);
      if ((await ApiKey.countDocuments({ userId: req.user.id, revokedAt: null })) >= MAX_ACTIVE_KEYS) {
        throw badRequest(`You can have at most ${MAX_ACTIVE_KEYS} active keys`);
      }
      const { key, prefix, hash } = newApiKey();
      const doc = await ApiKey.create({ userId: req.user.id, name, prefix, keyHash: hash });
      audit(req, 'apikey.create', doc.id);
      // The plaintext key is returned exactly once.
      res.status(201).json({ ...doc.toPublic(), key });
    }),
  );

  r.delete(
    '/:id',
    ah(async (req, res) => {
      const doc = await ApiKey.findOne({ _id: req.params.id, userId: req.user.id }).catch(() => null);
      if (!doc) throw notFound('API key not found');
      if (!doc.revokedAt) {
        doc.revokedAt = new Date();
        await doc.save();
        audit(req, 'apikey.revoke', doc.id);
      }
      res.json(doc.toPublic());
    }),
  );

  return r;
}
