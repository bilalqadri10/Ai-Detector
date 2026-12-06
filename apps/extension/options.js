const $ = (id) => document.getElementById(id);
const msg = (t, ok = true) => { $("msg").textContent = t; $("msg").className = ok ? "ok" : "err"; };
const send = (type, payload) =>
  new Promise((r) => chrome.runtime.sendMessage({ type, payload }, (x) => r(x || { ok: false, error: "no response" })));

(async () => {
  const { data } = await send("settings");
  $("apiBase").value = data.apiBase;
  $("autoRun").checked = data.autoRun !== false;
  $("maxImages").value = data.maxImages;
  $("minWords").value = data.minWords;
  if (data.apiKey) msg(`Connected — key ${data.apiKey.slice(0, 8)}…`);
})();

$("connect").onclick = async () => {
  msg("Connecting…");
  const r = await send("provision", {
    apiBase: $("apiBase").value.trim().replace(/\/$/, ""),
    email: $("email").value.trim(),
    password: $("password").value,
  });
  if (r.ok) { $("password").value = ""; msg("Connected. API key stored."); }
  else msg(r.error, false);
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
