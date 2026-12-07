import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { Submission } from '../src/models/index.js';
import { corsOrigin } from '../src/app.js';
import { DOCX_MIME, PNG, TEXT, docxOf, makeTestApp } from './helpers.js';

let ctx;
let token;
const auth = () => ({ Authorization: `Bearer ${token}` });

before(async () => {
  ctx = await makeTestApp();
  const res = await request(ctx.app).post('/v1/auth/register').send({ email: 'Admin@Example.com', password: 'password123', name: 'Admin' });
  assert.equal(res.status, 201);
  token = res.body.accessToken;
});
after(async () => ctx.close());

describe('cors', () => {
  const decide = (allowed, origin) =>
    new Promise((resolve) => corsOrigin(allowed)(origin, (_e, ok) => resolve(ok)));
  const WEB = 'http://127.0.0.1:5173';

  it('allows the configured web origins', async () => {
    assert.equal(await decide([WEB], WEB), true);
  });

  it('refuses an origin that is not configured', async () => {
    assert.equal(await decide([WEB], 'https://evil.example.com'), false);
  });

  it('allows a request with no Origin at all (curl, server-to-server)', async () => {
    assert.equal(await decide([WEB], undefined), true);
  });

  /**
   * The extension's service worker sends Origin: chrome-extension://<id>, and
   * an unpacked extension's id differs per machine. Without the wildcard the
   * preflight returns no Access-Control-Allow-Origin, Chrome drops the
   * response, and fetch rejects with a bare TypeError that reads as "the API
   * is down" when it is running perfectly.
   */
  it('refuses an extension origin unless the wildcard is configured', async () => {
    assert.equal(await decide([WEB], 'chrome-extension://abcdefghijklmnop'), false);
  });

  it('allows any extension origin when chrome-extension://* is configured', async () => {
    const allowed = [WEB, 'chrome-extension://*'];
    assert.equal(await decide(allowed, 'chrome-extension://abcdefghijklmnop'), true);
    assert.equal(await decide(allowed, 'chrome-extension://qrstuvwxyz123456'), true);
  });

  it('the wildcard does not open the door to ordinary websites', async () => {
    assert.equal(await decide([WEB, 'chrome-extension://*'], 'https://evil.example.com'), false);
  });
});

describe('auth', () => {
  it('first user is admin and can log in', async () => {
    const res = await request(ctx.app).post('/v1/auth/login').send({ email: 'admin@example.com', password: 'password123' });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, 'admin');
    const me = await request(ctx.app).get('/v1/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`);
    assert.equal(me.body.user.email, 'admin@example.com');
  });

  it('rejects duplicates, bad passwords and missing tokens', async () => {
    assert.equal((await request(ctx.app).post('/v1/auth/register').send({ email: 'admin@example.com', password: 'password123' })).status, 409);
    assert.equal((await request(ctx.app).post('/v1/auth/login').send({ email: 'admin@example.com', password: 'nope-nope' })).status, 401);
    assert.equal((await request(ctx.app).get('/v1/submissions')).status, 401);
    assert.equal((await request(ctx.app).post('/v1/auth/register').send({ email: 'x@y.com', password: 'short' })).status, 400);
  });

  it('refreshes tokens', async () => {
    const login = await request(ctx.app).post('/v1/auth/login').send({ email: 'admin@example.com', password: 'password123' });
    const res = await request(ctx.app).post('/v1/auth/refresh').send({ refreshToken: login.body.refreshToken });
    assert.equal(res.status, 200);
    assert.ok(res.body.accessToken);
    // an access token is not accepted as a refresh token
    assert.equal((await request(ctx.app).post('/v1/auth/refresh').send({ refreshToken: login.body.accessToken })).status, 401);
  });
});

describe('detection', () => {
  it('detects text synchronously and lists it in history', async () => {
    const res = await request(ctx.app).post('/v1/detect').set(auth()).send({ text: TEXT });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'done');
    assert.equal(res.body.result.verdict, 'ai_generated');
    assert.equal(res.body.text, TEXT);

    const list = await request(ctx.app).get('/v1/submissions').set(auth());
    assert.equal(list.status, 200);
    assert.ok(list.body.items.some((i) => i.id === res.body.id && i.preview.startsWith('The industrial')));

    const job = await request(ctx.app).get(`/v1/jobs/${res.body.id}`).set(auth());
    assert.equal(job.body.status, 'done');
  });

  it('deduplicates identical content by SHA-256', async () => {
    const before = ctx.inference.calls.text;
    const res = await request(ctx.app).post('/v1/detect').set(auth()).send({ text: `${TEXT}\r\n` }); // normalises to same text
    assert.equal(res.status, 200);
    assert.equal(res.body.cached, true);
    assert.equal(ctx.inference.calls.text, before);
  });

  it('accepts image uploads, stores the heatmap and serves it via a signed URL', async () => {
    const res = await request(ctx.app).post('/v1/detect').set(auth()).attach('file', PNG, 'pixel.png');
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.modality, 'image');
    const heatmapUrl = res.body.result.evidence.heatmap_url;
    assert.ok(heatmapUrl && !res.body.result.evidence.heatmap_png_b64);
    const img = await request(ctx.app).get(heatmapUrl);
    assert.equal(img.status, 200);
    assert.equal(img.headers['content-type'], 'image/png');
    assert.equal((await request(ctx.app).get(heatmapUrl.replace(/sig=[^&]+/, 'sig=forged'))).status, 403);
    assert.equal((await request(ctx.app).get(res.body.mediaUrl)).status, 200);
  });

  it('accepts .txt uploads as text', async () => {
    const res = await request(ctx.app).post('/v1/detect').set(auth()).attach('file', Buffer.from('A different text that was uploaded as a file.'), 'essay.txt');
    assert.equal(res.status, 200);
    assert.equal(res.body.modality, 'text');
  });

  it('rejects unsupported files and bad bodies', async () => {
    // a legacy .doc is recognised but unreadable: say so rather than "unsupported"
    const doc = Buffer.from('\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1' + '\0'.repeat(512), 'binary');
    const res = await request(ctx.app).post('/v1/detect').set(auth()).attach('file', doc, 'old.doc');
    assert.equal(res.status, 415);
    assert.match(res.body.error.message, /\.docx or PDF/);
    assert.equal((await request(ctx.app).post('/v1/detect').set(auth()).send({})).status, 400);
    assert.equal((await request(ctx.app).post('/v1/detect').set(auth()).send({ text: 'a', url: 'https://x.com/a.png' })).status, 400);
  });

  it('refuses a PDF with no text layer instead of scoring an empty string', async () => {
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
    const res = await request(ctx.app).post('/v1/detect').set(auth()).attach('file', pdf, 'scan.pdf');
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /text|read/i);
  });

  it('scores a DOCX as text, keeping the document mime', async () => {
    const prose =
      'The committee reviewed the quarterly submission in detail and agreed that the ' +
      'proposed schedule was workable. Several members asked for clarification on the ' +
      'budget line covering external contractors, which the chair undertook to provide ' +
      'before the next meeting of the working group.';
    const res = await request(ctx.app)
      .post('/v1/detect').set(auth())
      .attach('file', await docxOf(prose), 'minutes.docx');
    assert.equal(res.status, 200);
    assert.equal(res.body.modality, 'text');
    assert.equal(res.body.mime, DOCX_MIME);
    assert.ok(res.body.preview.startsWith('The committee reviewed'));
  });

  it('blocks URLs pointing at private addresses (SSRF)', async () => {
    const res = await request(ctx.app).post('/v1/detect').set(auth()).send({ url: 'http://127.0.0.1:9/secret.png' });
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /private or reserved/);
  });

  it('marks non-retryable inference failures as failed', async () => {
    ctx.inference.fail = Object.assign(new Error('could not decode image'), { retryable: false });
    try {
      const res = await request(ctx.app).post('/v1/detect').set(auth()).send({ text: 'Unique text that has never been analysed before today.' });
      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'failed');
      assert.equal(res.body.error, 'could not decode image');
    } finally {
      ctx.inference.fail = null;
    }
  });

  it('only lets owners read and delete submissions', async () => {
    const other = await request(ctx.app).post('/v1/auth/register').send({ email: 'user@example.com', password: 'password123' });
    assert.equal(other.body.user.role, 'user');
    const mine = await Submission.findOne({ modality: 'text' });
    const res = await request(ctx.app).get(`/v1/submissions/${mine.id}`).set('Authorization', `Bearer ${other.body.accessToken}`);
    assert.equal(res.status, 404);
    assert.equal((await request(ctx.app).get('/v1/admin/stats').set('Authorization', `Bearer ${other.body.accessToken}`)).status, 403);
  });
});

describe('api keys, rate limits and admin', () => {
  it('creates, uses and revokes API keys', async () => {
    const created = await request(ctx.app).post('/v1/keys').set(auth()).send({ name: 'extension' });
    assert.equal(created.status, 201);
    const key = created.body.key;
    assert.match(key, /^adk_/);
    const res = await request(ctx.app).post('/v1/detect').set('X-API-Key', key).send({ text: 'Text sent with an API key for testing purposes only.' });
    assert.equal(res.status, 200);
    assert.equal(res.body.client, 'api');
    await request(ctx.app).delete(`/v1/keys/${created.body.id}`).set(auth());
    assert.equal((await request(ctx.app).get('/v1/submissions').set('X-API-Key', key)).status, 401);
    const list = await request(ctx.app).get('/v1/keys').set(auth());
    assert.ok(list.body.items.every((k) => !('keyHash' in k) && !('key' in k)));
  });

  it('enforces per-tier rate limits configured by an admin', async () => {
    const patched = await request(ctx.app).patch('/v1/admin/settings').set(auth()).send({ rateLimits: { free: 2 } });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.rateLimits.free, 2);
    ctx.settings.invalidate();
    const codes = [];
    for (let i = 0; i < 3; i += 1) {
      codes.push((await request(ctx.app).post('/v1/detect').set(auth()).send({ text: `rate limit probe number ${i} with enough words` })).status);
    }
    assert.deepEqual(codes, [200, 200, 429]);
    await request(ctx.app).patch('/v1/admin/settings').set(auth()).send({ rateLimits: { free: 1000 } });
    ctx.settings.invalidate();
  });

  it('reports stats and health', async () => {
    const stats = await request(ctx.app).get('/v1/admin/stats').set(auth());
    assert.equal(stats.status, 200);
    assert.ok(stats.body.submissions.byModality.text >= 1);
    const health = await request(ctx.app).get('/health');
    assert.equal(health.body.status, 'ok');
  });
});
