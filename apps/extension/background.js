/**
 * Service worker: the only place that talks to the API.
 *
 * Content scripts run in the page's origin, so a fetch from there would be a
 * cross-origin request and would need the API to allow every site. Routing
 * every call through the worker keeps the API key out of the page as well --
 * a page script can read anything the content script holds.
 */

const DEFAULTS = {
  apiBase: "http://127.0.0.1:4000",
  apiKey: "",
  autoRun: true,
  maxImages: 4,
  minWords: 40,
};

async function settings() {
  return { ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) };
}

async function call(path, { method = "POST", body, cfg }) {
  const headers = { "Content-Type": "application/json" };
  if (cfg.apiKey) headers["X-API-Key"] = cfg.apiKey;
  const res = await fetch(cfg.apiBase + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    const msg = data?.error?.message || data?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

/** Exchange email+password for a long-lived API key, so there is no token to refresh. */
async function provision({ apiBase, email, password }) {
  const cfg = { apiBase, apiKey: "" };
  let token;
  try {
    const r = await call("/v1/auth/login", { body: { email, password }, cfg });
    token = r.accessToken;
  } catch (e) {
    const r = await call("/v1/auth/register", { body: { email, password, name: "Extension" }, cfg });
    token = r.accessToken;
  }
  if (!token) throw new Error("Could not sign in");
  const res = await fetch(`${apiBase}/v1/keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: `Browser extension ${new Date().toISOString().slice(0, 10)}` }),
  });
  const data = await res.json();
  if (!res.ok || !data.key) throw new Error(data?.error?.message || "Could not create API key");
  await chrome.storage.local.set({ apiBase, apiKey: data.key });
  return { ok: true, prefix: data.prefix };
}

/**
 * `/v1/detect` only waits `SYNC_WAIT_MS` (2.5s) for the worker. Anything
 * slower -- which is every request when inference runs on CPU -- comes back
 * as `status:"pending"` with no verdict, so the result has to be polled.
 */
async function settle(sub, cfg, tries = 40) {
  let cur = sub;
  for (let i = 0; i < tries && cur && (cur.status === "pending" || cur.status === "processing"); i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      cur = await call(`/v1/submissions/${cur.id}`, { method: "GET", cfg });
    } catch { break; }
  }
  return cur;
}

/** The API returns camelCase at the top level and snake_case inside `result`. */
function normalise(sub) {
  const r = sub?.result || {};
  return {
    verdict: sub?.verdict ?? r.verdict ?? null,
    ai_probability: sub?.aiProbability ?? r.ai_probability ?? null,
    components: r.components || {},
    evidence: r.evidence || {},
    model_name: r.model_name || sub?.modality || "ai-detector",
    model_version: r.model_version || r.version || "",
    latency_ms: r.latency_ms,
    status: sub?.status,
    error: sub?.error || r.error || null,
  };
}

async function analysePage({ text, images }) {
  const cfg = await settings();
  if (!cfg.apiKey) throw new Error("Not configured: open the extension options and sign in.");

  const out = { text: null, images: [], errors: [] };

  if (text && text.split(/\s+/).length >= cfg.minWords) {
    try {
      const sub = await call("/v1/detect", { body: { text }, cfg });
      out.text = normalise(await settle(sub, cfg));
    } catch (e) {
      out.errors.push(`text: ${e.message}`);
    }
  }

  for (const url of (images || []).slice(0, cfg.maxImages)) {
    try {
      out.images.push({ url, ...normalise(await settle(await detectImage(url, cfg), cfg)) });
    } catch (e) {
      out.images.push({ url, error: e.message });
    }
  }
  return out;
}

/**
 * Upload the image bytes rather than passing the URL. The API fetches URLs
 * server-side behind an SSRF guard, so it cannot reach private hosts, and it
 * would miss images that need the page's own cookies anyway.
 */
async function detectImage(url, cfg) {
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error(`image fetch ${res.status}`);
  const blob = await res.blob();
  if (blob.size > 20 * 1024 * 1024) throw new Error("image too large");
  const name = (url.split("/").pop() || "image").split("?")[0] || "image.jpg";
  const fd = new FormData();
  fd.append("file", blob, name);
  const headers = {};
  if (cfg.apiKey) headers["X-API-Key"] = cfg.apiKey;
  const r = await fetch(cfg.apiBase + "/v1/detect", { method: "POST", headers, body: fd });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || `HTTP ${r.status}`);
  return data;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    try {
      if (msg.type === "analyse") reply({ ok: true, data: await analysePage(msg.payload) });
      else if (msg.type === "settings") reply({ ok: true, data: await settings() });
      else if (msg.type === "provision") reply({ ok: true, data: await provision(msg.payload) });
      else if (msg.type === "save") {
        await chrome.storage.local.set(msg.payload);
        reply({ ok: true, data: await settings() });
      } else if (msg.type === "health") {
        const cfg = await settings();
        reply({ ok: true, data: await call("/health", { method: "GET", cfg }) });
      } else reply({ ok: false, error: `unknown message ${msg.type}` });
    } catch (e) {
      reply({ ok: false, error: e.message });
    }
  })();
  return true; // keep the channel open for the async reply
});
