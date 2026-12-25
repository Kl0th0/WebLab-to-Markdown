"use strict";
/* Runs on WebLab pages: does the export when the popup asks, shows progress. */

(() => {
  // Firefox's page-level fetch sends the request exactly as WebLab itself would.
  const pageFetch = typeof content !== "undefined" && content.fetch ? content.fetch.bind(content) : fetch;
  let busy = false, box, timer;

  async function request(url) {
    const r = await pageFetch(url, { credentials: "include" });
    if (!r.ok) throw new Error(`WebLab answered with error ${r.status}.`);
    return r;
  }

  const net = {
    async page(url) {
      const r = await request(url);
      return { url: r.url, dom: new DOMParser().parseFromString(await r.text(), "text/html") };
    },
    async image(url) {
      const blob = await (await request(url)).blob();
      if (!blob.type.startsWith("image/")) throw new Error("not an image");
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.replace(/;charset=[^;,]*/i, ""));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    },
  };

  function say(message, kind = "busy") {
    clearTimeout(timer);
    if (!box) {
      box = document.createElement("div");
      box.id = "weblab-to-markdown-status";
      box.setAttribute("role", "status");
      box.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483647;max-width:340px;" +
        "padding:12px 16px;border-radius:8px;color:#fff;font:14px/1.4 system-ui,sans-serif;" +
        "box-shadow:0 4px 16px rgba(0,0,0,.25)";
      document.body.append(box);
    }
    box.style.background = { busy: "#2b6a92", done: "#2f7a45", error: "#a93226" }[kind];
    box.textContent = message;
    if (kind !== "busy") timer = setTimeout(() => { box.remove(); box = null; }, kind === "done" ? 6000 : 12000);
  }

  function save(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) + ".md";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function run(opts) {
    if (busy) return;
    busy = true;
    try {
      say("Reading folder…");
      const r = await WebLab.exportFolder(location.href, net, opts, (p) => say("Reading: " + p));
      save(r.title, r.markdown);
      const problems = [
        r.failed && `${r.failed} page(s) could not be read (marked in the file)`,
        r.missingImages && `${r.missingImages} image(s) kept as links`,
      ].filter(Boolean);
      say(`Saved ${r.questions} question${r.questions === 1 ? "" : "s"}.` +
        (problems.length ? " But " + problems.join(", ") + "." : ""), problems.length ? "error" : "done");
    } catch (e) {
      say("Export failed: " + e.message, "error");
    } finally {
      busy = false;
    }
  }

  browser.runtime.onMessage.addListener((msg) => {
    if (msg.type === "status") return Promise.resolve({ ok: WebLab.isAssignmentPage(location.href), busy });
    if (msg.type === "export") { run(msg.options); return Promise.resolve({ started: true }); }
  });
})();
