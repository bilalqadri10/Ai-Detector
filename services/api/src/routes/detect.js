import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { Submission } from '../models/index.js';
import { sha256 } from '../lib/crypto.js';
import { AppError, ah, badRequest } from '../lib/errors.js';
import { extractText } from '../lib/document.js';
import { isTextFilename, sniff } from '../lib/filetype.js';
import { checkUrlSafety } from '../lib/safebrowsing.js';
import { safeFetch } from '../lib/ssrf.js';
import { serializeSubmission } from '../lib/serialize.js';
import { detectRequests } from '../metrics.js';

const detectBody = z
  .object({
    text: z.string().optional(),
    url: z.string().trim().url().max(2048).optional(),
  })
  .refine((b) => (b.text !== undefined) !== (b.url !== undefined), { message: 'Provide exactly one of: file, text, url' });

const lookupBody = z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/) });

/**
 * `retentionHours: 0` means keep the submission forever. The TTL index on
 * `expiresAt` only expires a document whose value is a Date, so storing null
 * opts the row out of automatic deletion -- which is what a permanent
 * per-user detection history needs.
 */
const expiryFor = (retentionHours) =>
  retentionHours > 0 ? new Date(Date.now() + retentionHours * 3600 * 1000) : null;

const clientOf = (req) => {
  const c = req.get('x-client');
  if (c === 'web' || c === 'extension') return c;
  return req.user.via === 'api_key' ? 'api' : 'web';
};

export function detectRoutes({ config, storage, queue, signer, settings, auth, limiter, uploadMw }) {
  const r = Router();

  function textInput(text, source, filename) {
    const normalised = text.replace(/\r\n?/g, '\n').trim();
    if (!normalised) throw badRequest('Text is empty');
    if (normalised.length > config.maxTextChars) throw new AppError(413, 'payload_too_large', `Text exceeds ${config.maxTextChars} characters`);
    return { modality: 'text', source, text: normalised, mime: 'text/plain', filename, size: Buffer.byteLength(normalised) };
  }

  /**
   * A PDF/DOCX/ODT/RTF upload is scored as text. The extracted prose becomes
   * the submission's text, but the original mime and filename are kept so the
   * history shows what was uploaded rather than an anonymous blob of text.
   */
  async function documentInput(buffer, mime, source, filename, url) {
    const doc = await extractText(buffer, mime, { maxChars: config.maxTextChars });
    const input = { ...textInput(doc.text, source, filename), mime, document: {
      mime,
      pages: doc.totalPages ?? null,
      pagesRead: doc.pages ?? null,
      truncated: doc.truncated,
      characters: doc.text.length,
    } };
    return url ? { ...input, url } : input;
  }

  async function resolveInput(req) {
    if (req.file) {
      const name = req.file.originalname || 'upload';
      const t = await sniff(req.file.buffer, { allowText: isTextFilename(name) });
      if (t.modality === 'text') return textInput(t.text, 'upload', name);
      if (t.modality === 'document') return documentInput(req.file.buffer, t.mime, 'upload', name);
      return { modality: t.modality, source: 'upload', buffer: req.file.buffer, mime: t.mime, filename: name, size: req.file.size };
    }
    const body = detectBody.parse(req.body ?? {});
    if (body.text !== undefined) return textInput(body.text, 'text');

    const safety = await checkUrlSafety(body.url, config.safeBrowsingKey);
    if (!safety.safe) throw new AppError(422, 'unsafe_url', 'This URL is flagged by Google Safe Browsing');
    const fetched = await safeFetch(body.url, { maxBytes: config.maxUploadBytes });
    const ct = fetched.contentType.split(';')[0].trim().toLowerCase();
    if (ct === 'text/html' || ct === 'application/xhtml+xml') {
      throw new AppError(422, 'unsupported_url', 'Only direct links to files (images, documents or .txt) are supported, not web pages');
    }
    const name = decodeURIComponent(path.posix.basename(new URL(fetched.finalUrl).pathname)) || 'remote';
    const t = await sniff(fetched.buffer, { allowText: ct.startsWith('text/plain') || isTextFilename(name) });
    if (t.modality === 'text') return { ...textInput(t.text, 'url', name), url: body.url };
    if (t.modality === 'document') return documentInput(fetched.buffer, t.mime, 'url', name, body.url);
    return { modality: t.modality, source: 'url', url: body.url, buffer: fetched.buffer, mime: t.mime, filename: name, size: fetched.buffer.length };
  }

  r.post(
    '/detect',
    auth,
    limiter,
    uploadMw,
    ah(async (req, res) => {
      const s = await settings.get();
      const input = await resolveInput(req);
      if (!config.enabledModalities.includes(input.modality)) {
        throw new AppError(422, 'modality_not_enabled', `${input.modality} detection is not enabled yet`);
      }
      const hash = sha256(input.modality === 'text' ? input.text : input.buffer);
      const base = {
        userId: req.user.id,
        modality: input.modality,
        source: input.source,
        client: clientOf(req),
        sha256: hash,
        filename: input.filename,
        url: input.url,
        mime: input.mime,
        size: input.size,
        text: input.text,
        expiresAt: expiryFor(s.retentionHours),
      };

      // Idempotency: identical content analysed recently -> reuse the verdict.
      const prior = await Submission.findOne({
        sha256: hash,
        modality: input.modality,
        status: 'done',
        createdAt: { $gte: new Date(Date.now() - s.dedupHours * 3600 * 1000) },
      }).sort({ createdAt: -1 });
      if (prior) {
        const copy = await Submission.create({
          ...base,
          mediaKey: prior.mediaKey,
          status: 'done',
          cached: true,
          cachedFrom: prior._id,
          result: prior.result,
          completedAt: new Date(),
        });
        detectRequests.labels(input.modality, 'true').inc();
        return res.status(200).json(serializeSubmission(copy, signer, { detail: true }));
      }

      let mediaKey;
      if (input.buffer) {
        mediaKey = `media/${hash}`;
        if (!(await storage.exists(mediaKey))) await storage.put(mediaKey, input.buffer, input.mime);
      }
      const sub = await Submission.create({ ...base, mediaKey });
      detectRequests.labels(input.modality, 'false').inc();

      // Text/image: wait briefly so most requests complete synchronously.
      const settled = queue.waitFor(sub.id, config.syncWaitMs);
      await queue.enqueue(sub.id);
      await settled;
      const fresh = await Submission.findById(sub.id);
      const finished = fresh.status === 'done' || fresh.status === 'failed';
      res.status(finished ? 200 : 202).json(serializeSubmission(fresh, signer, { detail: true }));
    }),
  );

  // Cache probe for clients that can hash content locally (browser extension).
  r.post(
    '/lookup',
    auth,
    ah(async (req, res) => {
      const { sha256: hash } = lookupBody.parse(req.body);
      const s = await settings.get();
      const prior = await Submission.findOne({
        sha256: hash,
        status: 'done',
        createdAt: { $gte: new Date(Date.now() - s.dedupHours * 3600 * 1000) },
      }).sort({ createdAt: -1 });
      if (!prior) return res.json({ found: false });
      const copy = await Submission.create({
        userId: req.user.id,
        modality: prior.modality,
        source: prior.source,
        client: clientOf(req),
        sha256: hash,
        filename: prior.filename,
        url: prior.url,
        mime: prior.mime,
        size: prior.size,
        text: prior.text,
        mediaKey: prior.mediaKey,
        status: 'done',
        cached: true,
        cachedFrom: prior._id,
        result: prior.result,
        completedAt: new Date(),
        expiresAt: expiryFor(s.retentionHours),
      });
      detectRequests.labels(prior.modality, 'true').inc();
      res.json({ found: true, submission: serializeSubmission(copy, signer, { detail: true }) });
    }),
  );

  return r;
}
