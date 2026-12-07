/**
 * Runs on every page: pulls the readable text and the main images, asks the
 * service worker to score them, and draws a report in the top-right corner.
 *
 * The panel lives in a closed shadow root. Host pages have their own CSS and
 * their own `!important` rules; without the shadow boundary the panel would
 * inherit them and, worse, could change how the page itself renders.
 */

const PANEL_ID = "__aicd_panel_host";
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "NAV", "FOOTER", "HEADER", "ASIDE", "FORM"]);
const MIN_PARA_WORDS = 12;

/* ------------------------------------------------------------- extraction */
function readableText() {
  const root = document.querySelector("article, main, [role=main]") || document.body;
  if (!root) return "";
  const parts = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode(el) {
      if (SKIP_TAGS.has(el.tagName)) return NodeFilter.FILTER_REJECT;
      if (el.closest(`#${PANEL_ID}`)) return NodeFilter.FILTER_REJECT;
      if (el.getAttribute?.("aria-hidden") === "true") return NodeFilter.FILTER_REJECT;
      return /^(P|LI|BLOCKQUOTE|H1|H2|H3|TD|DD|SECTION|DIV)$/.test(el.tagName)
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  const seen = new Set();
  while (walk.nextNode()) {
    const el = walk.currentNode;
    // only take leaf-ish blocks, else every paragraph is counted twice
    if (el.querySelector("p, li, blockquote")) continue;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const t = (el.innerText || "").replace(/\s+/g, " ").trim();
    if (t.split(" ").length < MIN_PARA_WORDS) continue;
    if (seen.has(t)) continue;
    seen.add(t);
    parts.push(t);
  }
  return parts.join("\n\n").slice(0, 90000);
}

function pageImages(limit = 8) {
  const urls = [];
  for (const img of document.images) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w < 200 || h < 200) continue;                 // icons, spacers, avatars
    const src = img.currentSrc || img.src;
    if (!src || !/^https?:/i.test(src)) continue;     // skip data: and blob:
    if (urls.includes(src)) continue;
    urls.push(src);
    if (urls.length >= limit) break;
  }
  return urls;
}

/* ------------------------------------------------------------------ panel */
let shadow = null;

function ensurePanel() {
  let host = document.getElementById(PANEL_ID);
  if (host) return shadow;
  host = document.createElement("div");
  host.id = PANEL_ID;
  host.style.cssText = "all:initial;position:fixed;top:16px;right:16px;z-index:2147483647;";
  (document.body || document.documentElement).appendChild(host);
  shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = CSS;
  shadow.appendChild(style);
  const wrap = document.createElement("div");
  wrap.className = "panel";
  shadow.appendChild(wrap);
  return shadow;
}

const CSS = `
:host, * { box-sizing: border-box; }
.panel {
  width: 320px; max-height: 70vh; overflow: auto;
  font: 13px/1.45 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #0f172a; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;
  box-shadow: 0 10px 30px rgba(15,23,42,.18);
}
.hd { display:flex; align-items:center; gap:8px; padding:10px 12px; border-bottom:1px solid #eef2f7; }
.dot { width:9px; height:9px; border-radius:50%; background:#94a3b8; flex:none; }
.dot.ai { background:#dc2626; } .dot.real { background:#16a34a; } .dot.unc { background:#f59e0b; }
.ttl { font-weight:600; font-size:13px; flex:1; }
.btn { cursor:pointer; border:0; background:transparent; color:#64748b; font-size:15px; line-height:1; padding:2px 4px; }
.btn:hover { color:#0f172a; }
.bd { padding:12px; }
.verdict { font-size:15px; font-weight:700; margin:0 0 2px; }
.verdict.ai { color:#dc2626; } .verdict.real { color:#16a34a; } .verdict.unc { color:#b45309; }
.sub { color:#64748b; margin:0 0 10px; font-size:12px; }
.bar { height:6px; border-radius:99px; background:#e2e8f0; overflow:hidden; margin:8px 0 4px; }
.bar > i { display:block; height:100%; background:linear-gradient(90deg,#16a34a,#f59e0b,#dc2626); }
.row { display:flex; justify-content:space-between; gap:8px; padding:3px 0; font-size:12px; }
.row b { font-weight:600; }
.muted { color:#64748b; }
h4 { margin:12px 0 6px; font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:#64748b; }
.imgs { display:grid; grid-template-columns:repeat(2,1fr); gap:6px; }
.card { border:1px solid #e2e8f0; border-radius:8px; overflow:hidden; }
.card img { width:100%; height:56px; object-fit:cover; display:block; background:#f1f5f9; }
.card .lab { font-size:10px; padding:3px 5px; font-weight:600; }
.lab.ai { color:#dc2626; } .lab.real { color:#16a34a; } .lab.unc { color:#b45309; } .lab.err { color:#94a3b8; }
.err { color:#b91c1c; font-size:12px; }
.cta { width:100%; cursor:pointer; border:0; border-radius:8px; background:#4f46e5; color:#fff;
       font-weight:600; font-size:12px; padding:8px 10px; margin-top:4px; }
.cta:hover { background:#4338ca; }
.foot { border-top:1px solid #eef2f7; padding:7px 12px; font-size:11px; color:#94a3b8; display:flex; justify-content:space-between; }
.mini { cursor:pointer; width:38px; height:38px; border-radius:50%; border:1px solid #e2e8f0;
        background:#fff; box-shadow:0 6px 18px rgba(15,23,42,.18); display:flex; align-items:center;
        justify-content:center; font-weight:700; font-size:11px; }
`;

const pct = (p) => `${Math.round((p ?? 0) * 100)}%`;
const cls = (v) => (v === "ai_generated" ? "ai" : v === "real" ? "real" : "unc");
const label = (v) => (v === "ai_generated" ? "Likely AI-generated"
  : v === "real" ? "Looks human-written" : "Uncertain");

function render(state) {
  const sh = ensurePanel();
  const wrap = sh.querySelector(".panel");
  if (state.collapsed) {
    wrap.className = "";
    wrap.innerHTML = `<div class="mini" title="AI Content Detector">${
      state.data?.text ? pct(state.data.text.ai_probability) : "AI"}</div>`;
    wrap.querySelector(".mini").onclick = () => render({ ...state, collapsed: false });
    return;
  }
  wrap.className = "panel";

  if (state.status === "loading") {
    wrap.innerHTML = head("Scanning page…", "") + `<div class="bd muted">Analysing text and images…</div>`;
    bindHead(sh, state);
    return;
  }
  if (state.status === "needs_setup") {
    wrap.innerHTML = head("AI Content Detector", "") +
      `<div class="bd"><p class="sub" style="margin:0 0 10px">Not connected to the detection API yet.</p>
       <button class="cta" data-a="connect">Open settings and sign in</button></div>`;
    bindHead(sh, state);
    return;
  }
  if (state.status === "error") {
    wrap.innerHTML = head("AI Content Detector", "") +
      `<div class="bd"><div class="err">${esc(state.error)}</div>
       <button class="cta" data-a="connect">Open settings</button></div>`;
    bindHead(sh, state);
    return;
  }

  const d = state.data || {};
  const t = d.text;
  const v = t ? t.verdict : null;
  const spans = t?.evidence?.spans || [];
  const aiSpans = spans.filter((s) => (s.score ?? 0) >= 0.5).length;

  let html = head("AI Content Detector", v ? cls(v) : "");
  html += `<div class="bd">`;
  if (t) {
    html += `<p class="verdict ${cls(v)}">${label(v)}</p>
      <p class="sub">Page text · ${pct(t.ai_probability)} AI probability</p>
      <div class="bar"><i style="width:${Math.round((t.ai_probability ?? 0) * 100)}%"></i></div>`;
    if (spans.length) {
      html += `<div class="row"><span class="muted">Sentences flagged</span><b>${aiSpans} of ${spans.length}</b></div>`;
    }
    const comps = t.components || {};
    for (const [k, val] of Object.entries(comps)) {
      if (typeof val === "number") {
        html += `<div class="row"><span class="muted">${esc(k)}</span><b>${pct(val)}</b></div>`;
      }
    }
  } else {
    html += `<p class="sub">Not enough readable text on this page to judge.</p>`;
  }

  if (d.images?.length) {
    html += `<h4>Images (${d.images.length})</h4><div class="imgs">`;
    for (const im of d.images) {
      const iv = im.error ? null : im.verdict;
      html += `<div class="card"><img src="${esc(im.url)}" loading="lazy" alt="">
        <div class="lab ${im.error ? "err" : cls(iv)}">${
          im.error ? "unavailable" : `${label(iv).replace("Likely ", "").replace("Looks ", "")} ${pct(im.ai_probability)}`
        }</div></div>`;
    }
    html += `</div>`;
  }
  if (d.errors?.length) html += `<div class="err" style="margin-top:8px">${esc(d.errors.join("; "))}</div>`;
  html += `</div><div class="foot"><span>${esc(t?.model_name || "ai-detector")} ${esc(t?.model_version || t?.version || "")}</span><span>${
    t?.latency_ms ? Math.round(t.latency_ms) + " ms" : ""}</span></div>`;
  wrap.innerHTML = html;
  bindHead(sh, state);
}

function head(title, tone) {
  return `<div class="hd"><span class="dot ${tone}"></span><span class="ttl">${esc(title)}</span>
    <button class="btn" data-a="min" title="Minimise">—</button>
    <button class="btn" data-a="close" title="Hide">×</button></div>`;
}

function bindHead(sh, state) {
  sh.querySelectorAll("[data-a]").forEach((b) => {
    b.onclick = () => {
      const action = b.dataset.a;
      if (action === "min") render({ ...state, collapsed: true });
      else if (action === "connect") send("openOptions");
      else document.getElementById(PANEL_ID)?.remove();
    };
  });
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ------------------------------------------------------------------- run */
function send(type, payload) {
  return new Promise((resolve) =>
    chrome.runtime.sendMessage({ type, payload }, (r) => resolve(r || { ok: false, error: "no response" })));
}

let lastKey = "";

async function run(force = false) {
  const cfg = (await send("settings")).data || {};
  if (!force && cfg.autoRun === false) return;

  const text = readableText();
  const images = pageImages();
  const key = location.href + "|" + text.length + "|" + images.length;
  if (!force && key === lastKey) return;
  lastKey = key;

  if (!text && !images.length) return;              // nothing worth reporting

  render({ status: "loading" });
  const r = await send("analyse", { text, images });
  if (!r.ok && r.code === "not_configured") render({ status: "needs_setup" });
  else if (!r.ok) render({ status: "error", error: r.error });
  else render({ status: "done", data: r.data });
}

chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (m.type === "rescan") { run(true); reply({ ok: true }); }
  return true;
});

if (document.readyState === "complete") setTimeout(() => run(), 600);
else window.addEventListener("load", () => setTimeout(() => run(), 600));

// single-page apps swap content without a reload
let href = location.href;
new MutationObserver(() => {
  if (location.href !== href) { href = location.href; setTimeout(() => run(), 1200); }
}).observe(document, { subtree: true, childList: true });
