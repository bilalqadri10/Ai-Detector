import mongoose from 'mongoose';
import { GridFSBucket } from 'mongodb';

const BUCKET = 'media';

/**
 * Object storage backed by MongoDB GridFS: image bytes live in the same
 * database as the submissions that reference them, so a single `mongodump`
 * captures users, history and media together and nothing depends on a second
 * service (no S3, no MinIO, no local disk).
 *
 * GridFS rather than a Binary field on the submission: a BSON document is
 * capped at 16 MB and MAX_UPLOAD_MB is configurable past that, so the bytes
 * are chunked instead of inlined.
 *
 * Keys are the same `media/<sha>` / `heatmaps/<sha>` strings the other drivers
 * use; they become GridFS filenames, so switching drivers needs no migration
 * of the Submission documents.
 */
export function createGridFsStorage(assertKey) {
  let cached = null;

  function db() {
    const { connection } = mongoose;
    if (connection.readyState !== 1 || !connection.db) {
      throw new Error('gridfs storage requires an active MongoDB connection');
    }
    return connection.db;
  }

  function bucket() {
    // Rebuilt if the connection was replaced (reconnect, or a test harness).
    if (!cached || cached.db !== db()) {
      cached = { db: db(), bucket: new GridFSBucket(db(), { bucketName: BUCKET }) };
    }
    return cached.bucket;
  }

  const files = () => db().collection(`${BUCKET}.files`);

  async function removeByName(filename) {
    const docs = await files().find({ filename }, { projection: { _id: 1 } }).toArray();
    for (const d of docs) await bucket().delete(d._id);
    return docs.length;
  }

  return {
    kind: 'gridfs',

    async init() {
      // GridFS creates its collections lazily; the index is what makes
      // exists()/get() by filename cheap, and the sweeper's prefix scan sargable.
      await files().createIndex({ filename: 1, uploadDate: -1 });
    },

    async put(key, buffer, mime) {
      const filename = assertKey(key);
      // Content-addressed keys mean a re-put is the same bytes, but an orphaned
      // half-written upload would otherwise accumulate revisions under one name.
      await removeByName(filename);
      await new Promise((resolve, reject) => {
        const up = bucket().openUploadStream(filename, {
          metadata: { mime: mime || 'application/octet-stream' },
        });
        up.on('error', reject);
        up.on('finish', resolve);
        up.end(buffer);
      });
    },

    async get(key) {
      const filename = assertKey(key);
      const doc = await files().findOne({ filename }, { sort: { uploadDate: -1 } });
      if (!doc) {
        const err = new Error(`storage key not found: ${filename}`);
        err.code = 'ENOENT';
        throw err;
      }
      const chunks = [];
      await new Promise((resolve, reject) => {
        const down = bucket().openDownloadStream(doc._id);
        down.on('data', (c) => chunks.push(c));
        down.on('error', reject);
        down.on('end', resolve);
      });
      return { buffer: Buffer.concat(chunks), mime: doc.metadata?.mime || 'application/octet-stream' };
    },

    async exists(key) {
      return (await files().countDocuments({ filename: assertKey(key) }, { limit: 1 })) > 0;
    },

    async delete(key) {
      await removeByName(assertKey(key));
    },

    async listOlderThan(prefix, before) {
      // Prefix match as a range scan rather than a regex: it uses the
      // { filename: 1 } index directly and needs no pattern escaping.
      // The exclusive upper bound is the prefix with its last character
      // bumped by one, e.g. "media/" .. "media0" ("/" + 1 === "0").
      const upper = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
      const docs = await files()
        .find(
          { filename: { $gte: prefix, $lt: upper }, uploadDate: { $lt: before } },
          { projection: { filename: 1 } },
        )
        .toArray();
      return [...new Set(docs.map((d) => d.filename))];
    },
  };
}
