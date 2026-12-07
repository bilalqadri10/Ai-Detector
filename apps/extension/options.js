const $ = (id) => document.getElementById(id);
const msg = (t, ok = true) => { $("msg").textContent = t; $("msg").className = ok ? "ok" : "err"; };
const send = (type, payload) =>
  new Promise((r) => chrome.runtime.sendMessage({ type, payload }, (x) => r(x || { ok: false, error: "no response" })));

/** One place that says whether the extension is usable, so no screen has to guess. */
async function refresh() {
  const { data } = await send("settings");
  $("apiBase").value = data.apiBase;
  $("autoRun").checked = data.autoRun !== false;
  $("maxImages").value = data.maxImages;
  $("minWords").value = data.minWords;
  const el = $("state");
  if (data.apiKey) {
    el.textContent = `Connected — key ${data.apiKey.slice(0, 12)}…`;
    el.className = "state on";
  } else {
    el.textContent = "Not connected. Sign in below, or paste an API key.";
    el.className = "state off";
  }
  return data;
}

refresh();

$("connect").onclick = async () => {
  msg("Connecting…");
  const r = await send("provision", {
    apiBase: $("apiBase").value.trim().replace(/\/$/, ""),
    email: $("email").value.trim(),
    password: $("password").value,
  });
  if (r.ok) { $("password").value = ""; await refresh(); msg("Connected. API key stored."); }
  else msg(r.error, false);
};

$("useKey").onclick = async () => {
  const key = $("apiKey").value.trim();
  if (!key) return msg("Paste a key first.", false);
  await send("save", { apiBase: $("apiBase").value.trim().replace(/\/$/, ""), apiKey: key });
  $("apiKey").value = "";
  const h = await send("health");
  await refresh();
  msg(h.ok ? "Key saved. API reachable." : `Key saved, but the API did not answer: ${h.error}`, h.ok);
};

$("disconnect").onclick = async () => {
  await send("disconnect");
  await refresh();
  msg("Disconnected. The stored key was removed.");
};

$("test").onclick = async () => {
  await send("save", { apiBase: $("apiBase").value.trim().replace(/\/$/, "") });
  const r = await send("health");
  if (!r.ok) return msg(r.error, false);
  const i = r.data.inference || {};
  msg(`API ok · inference "${i.mode}" · text ${i.text ? "yes" : "no"} · image ${i.image ? "yes" : "no"}`);
};

$("save").onclick = async () => {
  await send("save", {
    apiBase: $("apiBase").value.trim().replace(/\/$/, ""),
    autoRun: $("autoRun").checked,
    maxImages: Number($("maxImages").value) || 4,
    minWords: Number($("minWords").value) || 40,
  });
  msg("Settings saved.");
};
