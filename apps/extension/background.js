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

async function call(path, { method = "POST", body, cfg, headers: extra }) {
  const headers = { "Content-Type": "application/json", ...(extra || {}) };
  if (cfg.apiKey) headers["X-API-Key"] = cfg.apiKey;
  let res;
  try {
    res = await fetch(cfg.apiBase + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // A DNS/connection failure reads as "Failed to fetch", which tells the
    // user nothing. Name the address that could not be reached instead.
    const err = new Error(`Cannot reach the API at ${cfg.apiBase} - is it running?`);
    err.status = 0;
    throw err;
  }
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error(data?.error?.message || data?.message || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Exchange email+password for a long-lived API key, so there is no token to refresh. */
async function provision({ apiBase, email, password }) {
  const base = normaliseBase(apiBase);
  if (!email || !password) throw new Error("Enter the email and password you use on the web app.");
  const cfg = { apiBase: base, apiKey: "" };

  let token;
  try {
    token = (await call("/v1/auth/login", { body: { email, password }, cfg })).accessToken;
  } catch (loginErr) {
    // Only a missing account justifies creating one. Registering after a wrong
    // password answers "email already registered", which hides the real cause
    // and sends you hunting for the wrong problem.
    if (loginErr.status && loginErr.status !== 401 && loginErr.status !== 404) throw loginErr;
    try {
      token = (await call("/v1/auth/register", { body: { email, password, name: "Extension" }, cfg })).accessToken;
    } catch (registerErr) {
      if (registerErr.status === 409 || /exist|registered|taken|in use/i.test(registerErr.message)) {
        throw new Error("That account exists, but the password was wrong.");
      }
      throw registerErr;
    }
  }
  if (!token) throw new Error("Signed in, but the API returned no access token.");

  const made = await call("/v1/keys", {
    body: { name: `Browser extension ${new Date().toISOString().slice(0, 10)}` },
    cfg,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!made.key) throw new Error("Signed in, but the API issued no key.");
  await chrome.storage.local.set({ apiBase: base, apiKey: made.key });
  return { ok: true, prefix: made.prefix };
}

/** Accept "127.0.0.1:4000/" and friends; reject what fetch would fail on obscurely. */
function normaliseBase(value) {
  let base = String(value || "").trim();
  while (base.endsWith("/")) base = base.slice(0, -1);
  if (!base) throw new Error("Set the API base URL first, e.g. http://127.0.0.1:4000");
  if (!base.startsWith("http://") && !base.startsWith("https://")) base = "http://" + base;
  try {
    new URL(base);
  } catch {
    throw new Error(`"${value}" is not a valid URL. Use http://127.0.0.1:4000`);
  }
  return base;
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
  if (!cfg.apiKey) {
    // Carries a code so the page panel can offer a button instead of an error:
    // a content script cannot open the options page by itself.
    const err = new Error("Not connected to the detection API yet.");
    err.code = "not_configured";
    throw err;
  }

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

/**
 * A fresh install has no API key, and the on-page panel that reports it cannot
 * open the options page itself -- so the extension would sit unusable with no
 * route to the one screen that fixes it. Open that screen once, on install.
 */
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== "install") return;
  const { apiKey } = await settings();
  if (!apiKey) chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    try {
      if (msg.type === "analyse") reply({ ok: true, data: await analysePage(msg.payload) });
      else if (msg.type === "settings") reply({ ok: true, data: await settings() });
      else if (msg.type === "provision") reply({ ok: true, data: await provision(msg.payload) });
      else if (msg.type === "save") {
        // An empty apiBase would be *stored*, and a stored "" beats the default
        // in settings(), leaving the extension pointed at nowhere with no sign
        // of why. Normalise it, or keep whatever is already set.
        const patch = { ...msg.payload };
        if ("apiBase" in patch) {
          patch.apiBase = String(patch.apiBase || "").trim()
            ? normaliseBase(patch.apiBase)
            : (await settings()).apiBase;
        }
        await chrome.storage.local.set(patch);
        reply({ ok: true, data: await settings() });
      } else if (msg.type === "health") {
        const cfg = await settings();
        reply({ ok: true, data: await call("/health", { method: "GET", cfg }) });
      } else if (msg.type === "openOptions") {
        chrome.runtime.openOptionsPage();
        reply({ ok: true });
      } else if (msg.type === "disconnect") {
        await chrome.storage.local.remove("apiKey");
        reply({ ok: true, data: await settings() });
      } else reply({ ok: false, error: `unknown message ${msg.type}` });
    } catch (e) {
      reply({ ok: false, error: e.message, code: e.code || null });
    }
  })();
  return true; // keep the channel open for the async reply
});
