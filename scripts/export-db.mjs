/**
 * Exports the `aidetect` database to a human-browsable folder: one JSON file
 * per collection, every stored image written out as a real file, and an
 * index.html that joins submissions to their user and their media.
 *
 *   node scripts/export-db.mjs [outDir] [--raw-hashes]
 *
 * Default outDir is the current user's Desktop. Password and API-key hashes
 * are masked unless --raw-hashes is passed: the export leaves the database's
 * access controls behind, so it should not casually carry credentials.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MongoClient, GridFSBucket } from 'mongodb';

const MONGO_URL = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/aidetect';
const DB_NAME = new URL(MONGO_URL.replace('mongodb://', 'http://')).pathname.slice(1) || 'aidetect';
const RAW = process.argv.includes('--raw-hashes');
/**
 * The real Desktop, which is not always <home>/Desktop: Windows lets the
 * shell folder be redirected (this machine points it at C:\Desktop), and
 * os.homedir() knows nothing about that. Ask the registry, fall back to the
 * conventional path only if that lookup fails.
 */
function desktopDir() {
  if (process.platform === 'win32') {
    try {
      // Ask Windows for the shell folder rather than assuming <home>/Desktop:
      // the Desktop can be redirected (this machine points it at C:/Desktop),
      // and os.homedir() knows nothing about that.
      const out = execFileSync(
        'powershell',
        ['-NoProfile', '-NonInteractive', '-Command', '[Environment]::GetFolderPath("Desktop")'],
        { encoding: 'utf8', windowsHide: true, timeout: 15000 },
      ).trim();
      if (out) return out;
    } catch {
      /* fall through to the conventional path below */
    }
  }
  return path.join(os.homedir(), 'Desktop');
}

const OUT =
  process.argv.slice(2).find((a) => !a.startsWith('--')) ||
  path.join(desktopDir(), 'AI-Detector-Database');

const MASKED = ['passwordHash', 'keyHash'];
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function mask(doc) {
  if (RAW) return doc;
  const out = { ...doc };
  for (const f of MASKED) {
    if (typeof out[f] === 'string') out[f] = `${out[f].slice(0, 12)}... [masked, ${out[f].length} chars]`;
  }
  return out;
}

/** Filesystem-safe name that still says which submission the file belongs to. */
const safeName = (s) => s.replace(/[^A-Za-z0-9._-]/g, '_');

async function main() {
  const client = new MongoClient(MONGO_URL, { serverSelectionTimeoutMS: 8000 });
  await client.connect();
  const db = client.db(DB_NAME);

  await fs.rm(path.join(OUT, 'json'), { recursive: true, force: true });
  await fs.rm(path.join(OUT, 'images'), { recursive: true, force: true });
  await fs.mkdir(path.join(OUT, 'json'), { recursive: true });
  await fs.mkdir(path.join(OUT, 'images'), { recursive: true });

  const names = (await db.listCollections().toArray()).map((c) => c.name).sort();
  const counts = {};

  // --- 1. every collection as readable JSON ------------------------------
  for (const name of names) {
    if (name === 'media.chunks') continue; // raw binary chunks; the images are written out below
    const docs = (await db.collection(name).find({}).toArray()).map(mask);
    counts[name] = docs.length;
    await fs.writeFile(path.join(OUT, 'json', `${name}.json`), JSON.stringify(docs, null, 2), 'utf8');
  }
  counts['media.chunks'] = await db.collection('media.chunks').countDocuments();

  // --- 2. the stored images, as files you can double-click ---------------
  const bucket = new GridFSBucket(db, { bucketName: 'media' });
  const files = await db.collection('media.files').find({}).toArray();
  const written = [];
  for (const f of files) {
    const ext = (f.metadata?.mime || '').includes('png') ? '.png' : (f.metadata?.mime || '').includes('jpeg') ? '.jpg' : '';
    const rel = path.join('images', safeName(f.filename) + (path.extname(f.filename) ? '' : ext));
    const chunks = [];
    await new Promise((res, rej) => {
      const s = bucket.openDownloadStream(f._id);
      s.on('data', (c) => chunks.push(c));
      s.on('error', rej);
      s.on('end', res);
    });
    await fs.writeFile(path.join(OUT, rel), Buffer.concat(chunks));
    written.push({ key: f.filename, rel: rel.replace(/\\/g, '/'), bytes: f.length, mime: f.metadata?.mime });
  }
  const byKey = new Map(written.map((w) => [w.key, w]));

  // --- 3. index.html: the history, joined and readable -------------------
  const users = await db.collection('users').find({}).toArray();
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const subs = await db.collection('submissions').find({}).sort({ createdAt: -1 }).toArray();

  const rows = subs.map((s) => {
    const u = userById.get(String(s.userId));
    const media = s.mediaKey ? byKey.get(s.mediaKey) : null;
    const heat = s.result?.evidence?.heatmap_key ? byKey.get(s.result.evidence.heatmap_key) : null;
    const p = s.result?.ai_probability;
    const verdict = s.result?.verdict || s.status;
    const cls = verdict === 'ai_generated' ? 'ai' : verdict === 'real' ? 'real' : 'unsure';
    const thumb = media ? `<img src="${esc(media.rel)}" alt="">` : '';
    const heatImg = heat ? `<img src="${esc(heat.rel)}" alt="" title="Grad-CAM">` : '';
    const excerpt = s.text ? esc(s.text.slice(0, 160)) + (s.text.length > 160 ? '...' : '') : '';
    return `<tr>
      <td class="mono">${esc(new Date(s.createdAt).toLocaleString())}</td>
      <td>${esc(u?.email || '(deleted user)')}</td>
      <td>${esc(s.modality)}</td>
      <td><span class="pill ${cls}">${esc(verdict)}</span></td>
      <td class="num">${p === undefined ? '' : (p * 100).toFixed(2) + '%'}</td>
      <td class="thumbs">${thumb}${heatImg}</td>
      <td class="excerpt">${excerpt || esc(s.filename || '')}</td>
      <td class="mono small">${esc(s.result?.model_name || '')} ${esc(s.result?.model_version || '')}</td>
    </tr>`;
  });

  const summary = Object.entries(counts)
    .map(([k, v]) => `<li><b>${esc(k)}</b> &mdash; ${v} document${v === 1 ? '' : 's'}</li>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>AI Detector &mdash; Database</title>
<style>
 :root { color-scheme: light dark; }
 body { font: 14px/1.55 -apple-system,"Segoe UI",Roboto,Arial,sans-serif; margin:0; padding:28px 32px;
        background:#f7f8fb; color:#111827; }
 @media (prefers-color-scheme: dark){ body{ background:#0f1115; color:#e6e8ec; } }
 h1 { font-size:20px; margin:0 0 2px; } h2 { font-size:15px; margin:28px 0 8px; }
 .sub { color:#6b7280; margin:0 0 18px; font-size:13px; }
 .cards { display:flex; flex-wrap:wrap; gap:10px; margin:0 0 6px; padding:0; list-style:none; }
 .cards li { background:#fff; border:1px solid #e5e7eb; border-radius:9px; padding:8px 12px; font-size:12.5px; }
 @media (prefers-color-scheme: dark){ .cards li{ background:#171a21; border-color:#262b36; } }
 table { border-collapse:collapse; width:100%; background:#fff; border:1px solid #e5e7eb;
         border-radius:10px; overflow:hidden; font-size:13px; }
 @media (prefers-color-scheme: dark){ table{ background:#171a21; border-color:#262b36; } }
 th { text-align:left; font-size:11.5px; text-transform:uppercase; letter-spacing:.04em; color:#6b7280;
      padding:9px 11px; border-bottom:1px solid #e5e7eb; white-space:nowrap; }
 td { padding:9px 11px; border-bottom:1px solid #f1f2f5; vertical-align:top; }
 @media (prefers-color-scheme: dark){ th,td{ border-color:#262b36; } }
 tr:last-child td { border-bottom:0; }
 .mono { font-family:ui-monospace,Consolas,monospace; font-size:12px; white-space:nowrap; }
 .small { font-size:11px; color:#6b7280; }
 .num { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
 .pill { display:inline-block; padding:2px 9px; border-radius:999px; font-size:11.5px; font-weight:600; }
 .pill.ai { background:#fde8e8; color:#9b1c1c; } .pill.real { background:#e3f5e9; color:#14603a; }
 .pill.unsure { background:#fdf3d7; color:#8a5a00; }
 .thumbs img { height:46px; width:46px; object-fit:cover; border-radius:6px; border:1px solid #e5e7eb;
               margin-right:5px; background:#fff; }
 .excerpt { max-width:380px; color:#374151; }
 @media (prefers-color-scheme: dark){ .excerpt{ color:#b9bec9; } }
 .note { margin-top:22px; font-size:12.5px; color:#6b7280; }
 code { font-family:ui-monospace,Consolas,monospace; background:#eceef3; padding:1px 5px; border-radius:4px; }
 @media (prefers-color-scheme: dark){ code{ background:#242935; } }
</style></head><body>
<h1>AI Content Detector &mdash; database</h1>
<p class="sub">Database <code>${esc(DB_NAME)}</code> on <code>${esc(MONGO_URL.replace(/\/\/.*@/, '//'))}</code>
 &middot; snapshot taken ${esc(new Date().toLocaleString())}</p>

<h2>Collections</h2>
<ul class="cards">${summary}</ul>

<h2>Detection history (${subs.length})</h2>
${subs.length ? `<table><thead><tr>
  <th>When</th><th>User</th><th>Type</th><th>Verdict</th><th>AI probability</th>
  <th>Image / heat-map</th><th>Content</th><th>Model</th>
</tr></thead><tbody>${rows.join('\n')}</tbody></table>`
  : '<p class="sub">No submissions stored yet. Run a detection, then refresh this snapshot.</p>'}

<p class="note">
  This is a <b>snapshot</b>, not a live view &mdash; re-run <code>Refresh.cmd</code> to update it.
  Full documents are in <code>json/</code>, stored images in <code>images/</code>.
  Password and API-key hashes are masked.
  For a live, editable view open <b>MongoDB Compass</b> and connect to
  <code>mongodb://127.0.0.1:27017</code>.
</p>
</body></html>`;

  await fs.writeFile(path.join(OUT, 'index.html'), html, 'utf8');
  await client.close();

  console.log(`exported to ${OUT}`);
  for (const [k, v] of Object.entries(counts)) console.log(`  ${k.padEnd(14)} ${v}`);
  console.log(`  images written  ${written.length}`);
}

main().catch((e) => {
  console.error(`export failed: ${e.message}`);
  console.error('is mongod running, and has the API stored anything yet?');
  process.exit(1);
});
