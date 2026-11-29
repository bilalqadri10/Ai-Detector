/** HTTP client for the internal Python inference service. */
export function createInferenceClient({ baseUrl, timeoutMs, token }) {
  async function call(path, init = {}) {
    const headers = { ...(init.headers || {}), ...(token ? { 'x-internal-token': token } : {}) };
    let res;
    try {
      res = await fetch(baseUrl + path, { ...init, headers, signal: AbortSignal.timeout(init.timeoutMs ?? timeoutMs) });
    } catch (e) {
      const err = new Error(`Inference service unreachable: ${e.cause?.code || e.message}`);
      err.retryable = true;
      throw err;
    }
    const body = await res.json().catch(() => null);
    if (res.ok && body) return body;
    const err = new Error(body?.error || `Inference service returned HTTP ${res.status}`);
    err.status = res.status;
    // 4xx = bad input, 503 = model not loaded: retrying will not help
    err.retryable = res.status >= 500 && res.status !== 503;
    throw err;
  }

  return {
    text: (text) =>
      call('/v1/infer/text', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) }),
    image: (buffer, mime, filename = 'image') => {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), filename);
      return call('/v1/infer/image', { method: 'POST', body: form });
    },
    health: () => call('/health', { method: 'GET', timeoutMs: 2000 }),
  };
}
