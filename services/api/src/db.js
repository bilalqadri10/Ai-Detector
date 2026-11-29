import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

let memoryServer = null;

/** Connects to MONGO_URL, or (dev only) to an in-memory MongoDB. */
export async function connectDb(config, log) {
  let url = config.mongoUrl;
  if (!url) {
    if (config.env === 'production') throw new Error('MONGO_URL is required in production');
    process.env.MONGOMS_DOWNLOAD_DIR ??= path.join(os.homedir(), '.cache', 'mongodb-binaries');
    const { MongoMemoryServer } = await import('mongodb-memory-server-core');
    memoryServer = await MongoMemoryServer.create();
    url = memoryServer.getUri('aidetect');
    log?.warn('MONGO_URL not set: using an in-memory MongoDB (data is lost on restart)');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(url);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
