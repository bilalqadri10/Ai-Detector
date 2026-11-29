import { Settings } from '../models/index.js';

/** Admin-configurable settings (DB) layered over env defaults, cached for 5 s. */
export function createSettingsService(defaults) {
  let cache = null;
  let cachedAt = 0;

  async function get() {
    if (cache && Date.now() - cachedAt < 5000) return cache;
    const doc = (await Settings.findById('global').lean()) || {};
    cache = {
      retentionHours: doc.retentionHours ?? defaults.retentionHours,
      dedupHours: doc.dedupHours ?? defaults.dedupHours,
      rateLimits: {
        free: doc.rateLimits?.free ?? defaults.rateLimits.free,
        pro: doc.rateLimits?.pro ?? defaults.rateLimits.pro,
      },
    };
    cachedAt = Date.now();
    return cache;
  }

  async function update(patch) {
    const $set = {};
    if (patch.retentionHours !== undefined) $set.retentionHours = patch.retentionHours;
    if (patch.dedupHours !== undefined) $set.dedupHours = patch.dedupHours;
    if (patch.rateLimits?.free !== undefined) $set['rateLimits.free'] = patch.rateLimits.free;
    if (patch.rateLimits?.pro !== undefined) $set['rateLimits.pro'] = patch.rateLimits.pro;
    await Settings.updateOne({ _id: 'global' }, { $set }, { upsert: true });
    cache = null;
    return get();
  }

  return { get, update, invalidate: () => (cache = null) };
}
