/**
 * Drives the real service worker with a stubbed `chrome` API.
 *
 * Needs the API running (npm run dev:api); it skips, rather than fails, when
 * nothing answers on API_BASE. Each run registers its own throwaway account,
 * so it does not depend on state left by an earlier run.
 *
 *   node apps/extension/test/connect.test.mjs
 */
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const BASE = process.env.API_BASE || "http://127.0.0.1:4000";
const HERE = dirname(fileURLToPath(import.meta.url));
const EMAIL = `ext-test-${Date.now()}@local.test`;
const PW = "ExtTest!2026";

let listener = null;
let optionsOpened = 0;
const store = {};

globalThis.chrome = {
  storage: {
    local: {
      async get(keys) {
        const out = {};
        for (const k of [].concat(keys)) if (k in store) out[k] = store[k];
        return out;
      },
      async set(obj) { Object.assign(store, obj); },
      async remove(keys) { for (const k of [].concat(keys)) delete store[k]; },
    },
  },
  runtime: {
    onMessage: { addListener: (fn) => { listener = fn; } },
    onInstalled: { addListener: () => {} },
    openOptionsPage: () => { optionsOpened += 1; },
  },
};

const reachable = await fetch(`${BASE}/health`).then((r) => r.ok).catch(() => false);
if (!reachable) {
  console.log(`SKIP: no API at ${BASE} (start it with: npm run dev:api)`);
  process.exit(0);
}

// On Windows a bare absolute path is not a valid ESM specifier.
await import(pathToFileURL(resolve(HERE, "..", "background.js")).href);
const send = (type, payload) => new Promise((done) => listener({ type, payload }, null, done));

let pass = 0;
const failures = [];
const check = (name, cond, detail = "") => {
  if (cond) { pass += 1; console.log(`  ok    ${name}`); }
  else { failures.push(name); console.log(`  FAIL  ${name}  ${detail}`); }
};

const LONG = "The committee reconvened after lunch and spent the whole afternoon arguing about the "
  + "wording of a single clause that nobody outside the room would ever read, and in the end they "
  + "left it exactly as it had been written the previous spring, which surprised nobody at all.";

let r = await send("analyse", { text: LONG, images: [] });
check("an unconfigured extension reports a code, not a bare error",
      r.ok === false && r.code === "not_configured", JSON.stringify(r));

r = await send("provision", { apiBase: "", email: EMAIL, password: PW });
check("an empty base URL is named", /Set the API base URL/.test(r.error || ""), r.error);

r = await send("provision", { apiBase: "not a url", email: EMAIL, password: PW });
check("a malformed base URL is rejected clearly", /not a valid URL/.test(r.error || ""), r.error);

r = await send("provision", { apiBase: "http://127.0.0.1:4999", email: EMAIL, password: PW });
check("an unreachable API names the address", /Cannot reach the API/.test(r.error || ""), r.error);

r = await send("provision", { apiBase: BASE.replace("http://", "") + "/", email: EMAIL, password: PW });
check("a host with no scheme and a trailing slash still connects", r.ok === true, JSON.stringify(r));
check("the stored base URL is normalised", store.apiBase === BASE, store.apiBase);
check("an API key was stored", typeof store.apiKey === "string" && store.apiKey.length > 10);

r = await send("provision", { apiBase: BASE, email: EMAIL, password: "definitely-not-it" });
check("a wrong password says so, instead of 'already registered'",
      /password was wrong/.test(r.error || ""), r.error);

await send("save", { apiBase: BASE });
r = await send("analyse", { text: LONG, images: [] });
check("a connected extension returns a verdict", r.ok === true && !!r.data?.text?.verdict,
      JSON.stringify(r).slice(0, 160));

await send("save", { apiBase: "" });
check("an empty base URL does not overwrite the stored one",
      (await send("settings")).data.apiBase === BASE, store.apiBase);

await send("save", { apiBase: " 127.0.0.1:4000/ " });
check("a messy base URL is normalised on save",
      (await send("settings")).data.apiBase === BASE, store.apiBase);

await send("openOptions");
check("a content script can open the options page", optionsOpened === 1, String(optionsOpened));

await send("disconnect");
check("disconnect clears the stored key", !store.apiKey);
r = await send("analyse", { text: LONG, images: [] });
check("and the extension returns to not_configured", r.code === "not_configured");

console.log(`\n${pass} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
