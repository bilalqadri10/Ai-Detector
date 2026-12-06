import fs from 'node:fs/promises';
import path from 'node:path';
import { createGridFsStorage } from './gridfs.js';

const KEY_RE = /^(media|heatmaps)\/[A-Za-z0-9._-]+$/;

export function assertKey(key) {
  if (!KEY_RE.test(key)) throw new Error(`invalid storage key: ${key}`);
  return key;
}

/**
 * Object storage: MongoDB GridFS, S3-compatible (MinIO in Docker), or a local
 * directory. `gridfs` keeps media in the same database as the submissions, so
 * no second service is needed and one backup covers everything.
 */
export function createStorage(cfg) {
  if (cfg.driver === 'gridfs') return createGridFsStorage(assertKey);
  if (cfg.driver === 's3') return createS3Storage(cfg.s3);
  return createLocalStorage(cfg.dir);
}

function createLocalStorage(dir) {
  const file = (key) => path.join(dir, ...assertKey(key).split('/'));
  return {
    kind: 'local',
    async init() {
      await fs.mkdir(path.join(dir, 'media'), { recursive: true });
      await fs.mkdir(path.join(dir, 'heatmaps'), { recursive: true });
    },
    async put(key, buffer, mime) {
      await fs.writeFile(file(key), buffer);
      await fs.writeFile(`${file(key)}.meta.json`, JSON.stringify({ mime }));
    },
    async get(key) {
      const buffer = await fs.readFile(file(key));
      let mime = 'application/octet-stream';
      try {
        mime = JSON.parse(await fs.readFile(`${file(key)}.meta.json`, 'utf8')).mime || mime;
      } catch {
        /* no sidecar */
      }
      return { buffer, mime };
    },
    async exists(key) {
      try {
        await fs.access(file(key));
        return true;
      } catch {
        return false;
      }
    },
    async delete(key) {
      await fs.rm(file(key), { force: true });
      await fs.rm(`${file(key)}.meta.json`, { force: true });
    },
    async listOlderThan(prefix, before) {
      const sub = path.join(dir, prefix.replace(/\/$/, ''));
      const names = await fs.readdir(sub).catch(() => []);
      const out = [];
      for (const name of names) {
        if (name.endsWith('.meta.json')) continue;
        const st = await fs.stat(path.join(sub, name)).catch(() => null);
        if (st && st.mtime < before) out.push(`${prefix.replace(/\/$/, '')}/${name}`);
      }
      return out;
    },
  };
}

function createS3Storage(cfg) {
  let s3;
  let sdk;
  const client = async () => {
    if (!s3) {
      sdk = await import('@aws-sdk/client-s3');
      s3 = new sdk.S3Client({
        endpoint: cfg.endpoint || undefined,
        region: cfg.region,
        forcePathStyle: true,
        credentials: cfg.accessKeyId ? { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } : undefined,
      });
    }
    return s3;
  };
  const Bucket = cfg.bucket;
  return {
    kind: 's3',
    async init() {
      const c = await client();
      try {
        await c.send(new sdk.HeadBucketCommand({ Bucket }));
      } catch {
        await c.send(new sdk.CreateBucketCommand({ Bucket }));
      }
    },
    async put(key, buffer, mime) {
      await (await client()).send(new sdk.PutObjectCommand({ Bucket, Key: assertKey(key), Body: buffer, ContentType: mime }));
    },
    async get(key) {
      const r = await (await client()).send(new sdk.GetObjectCommand({ Bucket, Key: assertKey(key) }));
      return { buffer: Buffer.from(await r.Body.transformToByteArray()), mime: r.ContentType || 'application/octet-stream' };
    },
    async exists(key) {
      try {
        await (await client()).send(new sdk.HeadObjectCommand({ Bucket, Key: assertKey(key) }));
        return true;
      } catch {
        return false;
      }
    },
    async delete(key) {
      await (await client()).send(new sdk.DeleteObjectCommand({ Bucket, Key: assertKey(key) }));
    },
    async listOlderThan(prefix, before) {
      const c = await client();
      const out = [];
      let ContinuationToken;
      do {
        const r = await c.send(new sdk.ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken }));
        for (const o of r.Contents || []) if (o.LastModified < before) out.push(o.Key);
        ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (ContinuationToken);
      return out;
    },
  };
}
