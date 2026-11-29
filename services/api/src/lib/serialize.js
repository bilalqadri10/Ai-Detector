/** Public JSON shape of a submission. `detail` adds the full result, text and media URL. */
export function serializeSubmission(sub, signer, { detail = false } = {}) {
  const o = typeof sub.toObject === 'function' ? sub.toObject() : sub;
  const result = o.result ? structuredClone(o.result) : null;
  if (result?.evidence?.heatmap_key) result.evidence.heatmap_url = signer.url(result.evidence.heatmap_key);

  const out = {
    id: String(o._id),
    modality: o.modality,
    source: o.source,
    client: o.client,
    status: o.status,
    cached: !!o.cached,
    filename: o.filename ?? null,
    url: o.url ?? null,
    mime: o.mime ?? null,
    size: o.size ?? null,
    sha256: o.sha256,
    preview: o.modality === 'text' ? (o.text || '').slice(0, 160) : o.filename || o.url || null,
    verdict: result?.verdict ?? null,
    aiProbability: result?.ai_probability ?? null,
    error: o.error ?? null,
    createdAt: o.createdAt,
    completedAt: o.completedAt ?? null,
    expiresAt: o.expiresAt,
  };
  if (detail) {
    out.result = result;
    if (o.modality === 'text') out.text = o.text;
    if (o.mediaKey) out.mediaUrl = signer.url(o.mediaKey);
  }
  return out;
}
