import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { createStorage } from '../src/storage/index.js';
import { PNG } from './helpers.js';

/**
 * The GridFS driver must satisfy the same contract as the local and S3
 * drivers, because the processor and the retention sweeper call it blind.
 */
describe('gridfs storage', () => {
  let memory;
  let storage;

  before(async () => {
    process.env.MONGOMS_DOWNLOAD_DIR ??= path.join(os.homedir(), '.cache', 'mongodb-binaries');
    const { MongoMemoryServer } = await import('mongodb-memory-server-core');
    memory = await MongoMemoryServer.create();
    await mongoose.connect(memory.getUri('gridfs-test'));
    storage = createStorage({ driver: 'gridfs' });
    await storage.init();
  });

  after(async () => {
    await mongoose.disconnect();
    await memory?.stop();
  });

  it('reports its kind', () => {
    assert.equal(storage.kind, 'gridfs');
  });

  it('round-trips bytes and mime', async () => {
    const key = 'media/abc123';
    assert.equal(await storage.exists(key), false);
    await storage.put(key, PNG, 'image/png');
    assert.equal(await storage.exists(key), true);
    const got = await storage.get(key);
    assert.deepEqual(got.buffer, PNG);
    assert.equal(got.mime, 'image/png');
  });

  it('re-putting a key leaves exactly one file, not a second revision', async () => {
    const key = 'media/dedup1';
    await storage.put(key, PNG, 'image/png');
    await storage.put(key, PNG, 'image/png');
    const n = await mongoose.connection.db.collection('media.files').countDocuments({ filename: key });
    assert.equal(n, 1);
  });

  it('defaults the mime when none is given', async () => {
    await storage.put('media/nomime', PNG);
    assert.equal((await storage.get('media/nomime')).mime, 'application/octet-stream');
  });

  it('throws ENOENT for a missing key', async () => {
    await assert.rejects(() => storage.get('media/absent'), (e) => e.code === 'ENOENT');
  });

  it('deletes bytes and their chunks', async () => {
    const key = 'media/todelete';
    await storage.put(key, PNG, 'image/png');
    await storage.delete(key);
    assert.equal(await storage.exists(key), false);
    const chunks = mongoose.connection.db.collection('media.chunks');
    const files = mongoose.connection.db.collection('media.files');
    assert.equal(await files.countDocuments({ filename: key }), 0);
    // no orphaned chunks left behind by the delete
    const ids = (await files.find({}, { projection: { _id: 1 } }).toArray()).map((d) => d._id);
    assert.equal(await chunks.countDocuments({ files_id: { $nin: ids } }), 0);
  });

  it('rejects keys outside the permitted prefixes', async () => {
    await assert.rejects(() => storage.put('../escape', PNG, 'image/png'), /invalid storage key/);
    await assert.rejects(() => storage.get('secrets/key'), /invalid storage key/);
  });

  it('listOlderThan matches only its own prefix, and only old files', async () => {
    await storage.put('media/fresh', PNG, 'image/png');
    await storage.put('heatmaps/fresh.png', PNG, 'image/png');

    // nothing is older than "now - 1 day"
    const past = await storage.listOlderThan('media/', new Date(Date.now() - 86400000));
    assert.deepEqual(past, []);

    // everything is older than "tomorrow", but heatmaps/ must not leak in
    const media = await storage.listOlderThan('media/', new Date(Date.now() + 86400000));
    assert.ok(media.includes('media/fresh'));
    assert.ok(!media.some((k) => k.startsWith('heatmaps/')), 'prefix bound leaked across buckets');

    const heat = await storage.listOlderThan('heatmaps/', new Date(Date.now() + 86400000));
    assert.deepEqual(heat, ['heatmaps/fresh.png']);
  });
});
