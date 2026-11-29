import { Submission } from './models/index.js';
import { jobDuration, verdicts } from './metrics.js';

/**
 * The job body shared by the BullMQ worker and the in-process (lite) queue:
 * load submission -> call inference -> store heatmap -> persist envelope.
 * Throws on failure; `err.retryable === false` means do not retry.
 */
export function createProcessor({ storage, inference, log }) {
  async function process(submissionId) {
    const started = Date.now();
    const sub = await Submission.findById(submissionId);
    if (!sub || sub.status === 'done') return;
    sub.status = 'processing';
    sub.attempts += 1;
    await sub.save();

    let envelope;
    if (sub.modality === 'text') {
      envelope = await inference.text(sub.text);
    } else if (sub.modality === 'image') {
      const { buffer } = await storage.get(sub.mediaKey);
      envelope = await inference.image(buffer, sub.mime, sub.filename || 'image');
    } else {
      const err = new Error(`${sub.modality} detection is not available yet`);
      err.retryable = false;
      throw err;
    }

    const ev = envelope.evidence || {};
    if (ev.heatmap_png_b64) {
      const key = `heatmaps/${sub.id}.png`;
      await storage.put(key, Buffer.from(ev.heatmap_png_b64, 'base64'), 'image/png');
      ev.heatmap_key = key;
    }
    delete ev.heatmap_png_b64;

    sub.result = envelope;
    sub.status = 'done';
    sub.error = undefined;
    sub.completedAt = new Date();
    sub.markModified('result');
    await sub.save();
    jobDuration.labels(sub.modality, 'done').observe((Date.now() - started) / 1000);
    verdicts.labels(sub.modality, envelope.verdict).inc();
    log?.info({ submissionId, modality: sub.modality, verdict: envelope.verdict, ms: Date.now() - started }, 'job done');
  }

  async function fail(submissionId, err) {
    const sub = await Submission.findOneAndUpdate(
      { _id: submissionId },
      { $set: { status: 'failed', error: err.message, completedAt: new Date() } },
      { new: true },
    );
    if (sub) jobDuration.labels(sub.modality, 'failed').observe((sub.completedAt - sub.createdAt) / 1000);
    log?.warn({ submissionId, err: err.message }, 'job failed permanently');
  }

  return { process, fail };
}
