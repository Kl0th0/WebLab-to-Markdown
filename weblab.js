"use strict";
/* Knows WebLab's pages: finds the questions in a folder and writes them out.
   Only read-only ".../view" pages are requested, so exporting never starts,
   saves or submits anything. */

const WebLab = (() => {
  const PAGE = /^\/[^/]+\/[^/]+\/assignment\/\d+(?:\/submission\/\d+)?(?=\/|$)/;

  const isAssignmentPage = (url) => PAGE.test(new URL(url).pathname);

  function viewUrl(url) {
    const u = new URL(url);
    const m = u.pathname.match(PAGE);
    if (!m) throw new Error("This is not a WebLab assignment or folder.");
    return u.origin + m[0] + (m[0].includes("/submission/") ? "/view" : "/");
  }

  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

  function pageTitle(doc) {
    const link = doc.querySelector("nav .breadcrumb li.active a");
    return clean(link && link.textContent) || clean(doc.title).replace(/^\W+/, "").replace(/ - [^-]*$/, "") || "WebLab";
  }

  async function load(url, net) {
    let doc = await net.page(url);
    if (!isAssignmentPage(doc.url) || !doc.dom.querySelector("nav .breadcrumb")) {
      throw new Error("WebLab did not show this page. Are you still signed in?");
    }
    // ".../assignment/123/" redirects to the editable page: switch to read-only.
    const view = viewUrl(doc.url);
    if (view !== doc.url && view.endsWith("/view") && url !== view) doc = await net.page(view);
    return doc;
  }

  /* Reads one page and, for real folders, everything below it. */
  async function read(url, net, progress, name, seen = new Set()) {
    const { dom, url: base } = await load(url, net);
    seen.add(base);
    const node = {
      title: name || pageTitle(dom),
      base,
      description: dom.querySelector(".assignment-info .assignment-text .wikitext"),
      questions: [...dom.querySelectorAll(".question-element")].map(question),
      code: [...dom.querySelectorAll("[id^='codeEditorPh'] textarea.inputTextarea")].map((t) => ({
        name: (t.closest(".tab-pane") || {}).id || "Code",
        text: t.value || t.textContent,
      })),
      codeLang: codeLanguage(dom),
      children: [],
    };
    // A "collection on a single page" already contains its questions.
    if (node.questions.length || node.code.length) return node;

    const links = [...dom.querySelectorAll("table.assignment-table a.assignment-link")]
      .map((a) => ({ title: clean(a.textContent), url: viewUrl(new URL(a.getAttribute("href"), base).href) }))
      .filter((l) => !seen.has(l.url));
    for (const [i, link] of links.entries()) {
      progress(`${link.title} (${i + 1} of ${links.length})`);
      try {
        node.children.push(await read(link.url, net, progress, link.title, seen));
      } catch (e) {
        node.children.push({ title: link.title, base: link.url, error: e.message, questions: [], code: [], children: [] });
      }
    }
    return node;
  }

  function codeLanguage(dom) {
    const m = [...dom.scripts].map((s) => s.textContent.match(/editor\.create\('[^']*',\s*\w+,\s*'([\w+#-]+)'/)).find(Boolean);
    return m ? m[1] : "";
  }

  function question(el) {
    const body = el.querySelector(".panel-body");
    const footer = el.querySelector(".panel-footer") || el;
    const options = [...footer.querySelectorAll("label.radio, label.checkbox")].map((label) => ({
      content: label.querySelector(".wikitext") || label,
      chosen: !!label.querySelector("input[checked]"),
    }));
    const heading = body.querySelector("h3");
    return {
      title: clean(heading && (heading.dataset.origTitle || heading.textContent)) || "Question",
      weight: clean((body.querySelector(".label") || {}).textContent),
      text: body.querySelector(".wikitext"),
      hint: clean((footer.querySelector(".help-block") || {}).textContent),
      options,
      answer: ((footer.querySelector("pre.raw-md") || {}).textContent || "").trim(),
    };
  }

  function allImages(node, out = new Set()) {
    const add = (el) => el && el.querySelectorAll("img").forEach((i) => out.add(new URL(i.getAttribute("src"), node.base).href));
    add(node.description);
    node.questions.forEach((q) => { add(q.text); q.options.forEach((o) => add(o.content)); });
    node.children.forEach((c) => allImages(c, out));
    return out;
  }

  const countQuestions = (n) =>
    n.questions.length + (n.code.length ? 1 : 0) + n.children.reduce((s, c) => s + countQuestions(c), 0);
  const countFailed = (n) => (n.error ? 1 : 0) + n.children.reduce((s, c) => s + countFailed(c), 0);

  function write(root, images, opts) {
    const out = [];
    const put = (...s) => out.push(...s.filter(Boolean));
    const head = (level, s) => put("#".repeat(Math.min(6, level)) + " " + Markdown.escapeText(s));

    function writeQuestion(q, base, level) {
      const ctx = { base, images, under: level };
      put(`*${q.options.length ? "Multiple choice" : "Open question"}${q.weight ? `, ${q.weight}` : ""}*`);
      if (q.text) put(Markdown.convert(q.text, ctx));
      if (q.options.length) {
        if (q.hint) put(q.hint + ":");
        put(q.options.map((o) =>
          `- [${opts.answers && o.chosen ? "x" : " "}] ` + Markdown.indent(Markdown.convert(o.content, ctx), 2)).join("\n"));
      } else if (opts.answers && q.answer) {
        put("**My answer:**", q.answer);
      }
    }

    function writeNode(node, level) {
      head(level, node.title);
      if (level === 1) put(`Source: <${node.base}>`);
      if (node.error) put(`> **Could not export this page:** ${Markdown.escapeText(node.error)}`);
      if (node.description) put(Markdown.convert(node.description, { base: node.base, images, under: level }));
      node.code.forEach((c) => put(`**${c.name}**`, Markdown.fence(c.text, node.codeLang)));

      const single = node.questions.length === 1 && node.questions[0].title === node.title;
      node.questions.forEach((q, i) => {
        if (!single) head(level + 1, q.title === "Question" ? `Question ${i + 1}` : q.title);
        writeQuestion(q, node.base, single ? level : level + 1);
      });
      node.children.forEach((c) => {
        if (level === 1) put("---");
        writeNode(c, level + 1);
      });
    }

    writeNode(root, 1);
    return out.join("\n\n") + "\n";
  }

  /* net: { page(url) -> {dom, url}, image(url) -> data URI } */
  async function exportFolder(url, net, opts, progress = () => {}) {
    const root = await read(viewUrl(url), net, progress);
    const questions = countQuestions(root);
    const failed = countFailed(root);
    if (!questions && !failed) throw new Error("No questions found on this page.");

    const images = new Map();
    let missingImages = 0;
    if (opts.images) {
      const all = [...allImages(root)];
      for (const [i, src] of all.entries()) {
        progress(`Image ${i + 1} of ${all.length}`);
        try { images.set(src, await net.image(src)); } catch { missingImages++; }
      }
    }
    return { title: root.title, markdown: write(root, images, opts), questions, failed, missingImages };
  }

  return { exportFolder, isAssignmentPage };
})();
