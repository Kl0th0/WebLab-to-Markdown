"use strict";
const $ = (id) => document.getElementById(id);
const defaults = { images: true, answers: false };

(async () => {
  const options = await browser.storage.local.get(defaults);
  for (const key of Object.keys(defaults)) {
    $(key).checked = options[key];
    $(key).addEventListener("change", () => browser.storage.local.set({ [key]: $(key).checked }));
  }

  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  let status = null;
  try { status = await browser.tabs.sendMessage(tab.id, { type: "status" }); } catch { /* not a WebLab tab */ }

  if (!status) $("note").textContent = "Open a WebLab folder first. If one is already open, reload the page.";
  else if (!status.ok) $("note").textContent = "Open an assignment folder in WebLab first.";
  else if (status.busy) $("note").textContent = "An export is already running.";
  else $("go").disabled = false;

  $("go").addEventListener("click", async () => {
    await browser.tabs.sendMessage(tab.id, {
      type: "export",
      options: { images: $("images").checked, answers: $("answers").checked },
    });
    window.close();
  });
})();
