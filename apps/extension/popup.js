const send = (type, payload) =>
  new Promise((r) => chrome.runtime.sendMessage({ type, payload }, (x) => r(x || { ok: false, error: "no response" })));

(async () => {
  const cfg = (await send("settings")).data || {};
  if (!cfg.apiKey) { document.getElementById("st").textContent = "Not connected — open Settings."; return; }
  const h = await send("health");
  document.getElementById("st").textContent = h.ok
    ? `API ok · ${h.data?.inference?.mode || "?"} mode`
    : `API unreachable: ${h.error}`;
})();

document.getElementById("scan").onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: "rescan" }, () => void chrome.runtime.lastError);
  window.close();
};
document.getElementById("opts").onclick = () => chrome.runtime.openOptionsPage();
