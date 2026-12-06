import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pino from 'pino';
import { createApp } from '../src/app.js';
import { bootstrap } from '../src/bootstrap.js';
import { loadConfig } from '../src/config.js';
import { disconnectDb } from '../src/db.js';
import { createSigner, createTokenService, loadJwtKeys } from '../src/lib/crypto.js';
import { createInlineQueue } from '../src/queue/index.js';

// 1x1 PNG
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

export const TEXT =
  'The industrial revolution transformed the economies of Europe in the nineteenth century. ' +
  'Factories replaced small workshops, and cities grew quickly as workers moved from the countryside. ' +
  'New machines such as the steam engine made production faster and cheaper than ever before.';

/** Inference fake that records calls and returns schema-shaped envelopes. */
export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * The smallest DOCX mammoth will read: a content-type map, the package
 * relationship, and a body of paragraphs. Built in-process so the document
 * tests need no binary fixture committed to the repo.
 */
export async function docxOf(...paragraphs) {
  const { default: JSZip } = await import('jszip');
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = paragraphs
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>`)
    .join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument'
    + '.wordprocessingml.document.main+xml"/></Types>');
  zip.folder('_rels').file('.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    + '/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.folder('word').file('document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
    + `<w:body>${body}</w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

export function fakeInference() {
  const calls = { text: 0, image: 0 };
  const env = (evidence) => ({
    verdict: 'ai_generated',
    confidence: 0.9,
    ai_probability: 0.9,
    thresholds: { low: 0.35, high: 0.65 },
    components: { a: 0.9 },
    evidence,
    model_name: 'fake',
    model_version: '0.0.1',
    latency_ms: 5,
    error: null,
  });
  return {
    calls,
    fail: null,
    async text(text) {
      calls.text += 1;
      if (this.fail) throw this.fail;
      return env({ type: 'text_spans', spans: [{ start: 0, end: Math.min(10, text.length), score: 0.9 }], notes: [] });
    },
    async image() {
      calls.image += 1;
      if (this.fail) throw this.fail;
      return env({ type: 'heatmap', method: 'grad-cam', heatmap_png_b64: PNG.toString('base64'), width: 1, height: 1, notes: [] });
    },
    async health() {
      return { status: 'ok', mode: 'fake', text: {}, image: {} };
    },
  };
}

export async function makeTestApp() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aidetect-test-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    STORAGE_DIR: path.join(tmp, 'media'),
    JWT_KEY_DIR: path.join(tmp, 'keys'),
    SYNC_WAIT_MS: '2000',
    JOB_BACKOFF_MS: '10',
    RATE_FREE_PER_MIN: '1000',
  });
  const log = pino({ level: 'silent' });
  const inference = fakeInference();
  const base = await bootstrap({ config, log, inference });
  const keys = loadJwtKeys(config.jwt, log);
  const tokens = createTokenService(keys, config.jwt);
  const signer = createSigner('test-secret');
  const queue = createInlineQueue(config.worker, base.processor, log);
  const app = createApp({ ...base, tokens, signer, queue, redis: null });
  return {
    app,
    inference,
    settings: base.settings,
    async close() {
      await disconnectDb();
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}
