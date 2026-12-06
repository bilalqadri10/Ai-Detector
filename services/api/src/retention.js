import { Submission } from './models/index.js';

/**
 * Media retention. Submission documents expire via a MongoDB TTL index on
 * `expiresAt`; this sweeper deletes stored files that are older than the
 * retention period and no longer referenced by any live submission.
 */
export function startRetentionSweeper({ storage, settings, log, intervalMs = 30 * 60 * 1000 }) {
  async function sweep() {
    const { retentionHours } = await settings.get();
    // 0 = keep media forever, matching the submissions that reference it.
    if (!retentionHours || retentionHours <= 0) return 0;
    const cutoff = new Date(Date.now() - retentionHours * 3600 * 1000);
    let deleted = 0;
    for (const [prefix, field] of [
      ['media/', 'mediaKey'],
      ['heatmaps/', 'result.evidence.heatmap_key'],
    ]) {
      for (const key of await storage.listOlderThan(prefix, cutoff)) {
        if (!(await Submission.exists({ [field]: key }))) {
          await storage.delete(key);
          deleted += 1;
        }
      }
    }
    if (deleted) log?.info({ deleted }, 'retention sweep removed expired media');
    return deleted;
  }
  const timer = setInterval(() => sweep().catch((err) => log?.error({ err }, 'retention sweep failed')), intervalMs);
  timer.unref();
  return { sweep, stop: () => clearInterval(timer) };
}
