"use strict";
/* HTML -> Markdown, for the tags WebLab's own Markdown renderer produces.
   Works on the raw server HTML, where formulas are still LaTeX text. */

const Markdown = (() => {
  // $$..$$, \[..\], \(..\): the delimiters WebLab's MathJax recognises.
  const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
  const BLOCK = new Set(["P", "DIV", "UL", "OL", "PRE", "TABLE", "BLOCKQUOTE", "HR",
    "H1", "H2", "H3", "H4", "H5", "H6", "SECTION", "FIGURE", "DL", "DT", "DD", "CENTER"]);

  // Stands for a <br> while a run of text is processed: WebLab sometimes puts
  // line breaks inside a formula, which must not cut the formula in two.
  const BR = "\uE000";

  const escapeText = (s) => s
    .replace(/([\\`*$])/g, "\\$1")
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, "\\_")
    .replace(/\](?=[([:])/g, "\\]")
    .replace(/<(?=[a-z/!?])/gi, "\\<")
    .replace(/&(?=#?\w+;)/g, "\\&");

  function text(raw, ctx) {
    let out = "", last = 0;
    for (const m of raw.matchAll(MATH)) {
      out += escapeText(raw.slice(last, m.index).replace(/\s+/g, " "));
      const display = m[3] === undefined;
      let tex = (m[1] ?? m[2] ?? m[3]).replaceAll(BR, "\n").trim();
      if (ctx.table) tex = tex.replace(/\\\|/g, "\\Vert ").replace(/\|/g, "\\vert ");
      if (!display || ctx.table) {
        out += "$" + tex.replace(/\s+/g, " ").trim() + "$";
      } else {
        // Blank lines are not allowed inside a display formula.
        out += "\n\n$$\n" + tex.replace(/\n\s*\n+/g, "\n") + "\n$$\n\n";
      }
      last = m.index + m[0].length;
    }
    out += escapeText(raw.slice(last).replace(/\s+/g, " "));
    return out.replaceAll(BR, ctx.table ? "<br>" : "  \n");
  }

  const wrap = (s, mark) => {
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return m[2] ? m[1] + mark + m[2] + mark + m[3] : s;
  };

  function codeSpan(s, ctx) {
    s = s.replace(/\s+/g, " ").trim();
    if (!s) return "";
    if (ctx.table) s = s.replace(/\|/g, "\\|");
    const ticks = "`".repeat(Math.max(0, ...(s.match(/`+/g) || []).map((t) => t.length)) + 1);
    const pad = /^`|`$/.test(s) ? " " : "";
    return ticks + pad + s + pad + ticks;
  }

  function fence(code, lang = "") {
    code = code.replace(/\r\n?/g, "\n").replace(/^\n+|\s+$/g, "");
    const longest = Math.max(2, ...(code.match(/`{3,}/g) || []).map((t) => t.length));
    const f = "`".repeat(longest + 1);
    return `${f}${lang}\n${code}\n${f}`;
  }

  function inline(node, ctx) {
    let out = "", run = "";
    for (const n of node.childNodes) {
      if (n.nodeType === 3) run += n.data;
      else if (n.nodeName.toUpperCase() === "BR") run += BR;
      else {
        out += text(run, ctx) + one(n, ctx);
        run = "";
      }
    }
    return out + text(run, ctx);
  }

  function image(el, ctx) {
    const src = new URL(el.getAttribute("src") || "", ctx.base).href;
    const alt = (el.getAttribute("alt") || decodeURIComponentSafe(src.split("/").pop().split("?")[0]) || "image")
      .replace(/[[\]\n]/g, " ");
    return `![${alt}](${ctx.images.get(src) || src.replace(/[()\s]/g, encodeURIComponent)})`;
  }

  function decodeURIComponentSafe(s) {
    try { return decodeURIComponent(s); } catch { return s; }
  }

  function table(el, ctx) {
    const c = { ...ctx, table: true };
    const cell = (td) => inline(td, c).replace(/\s*\n\s*/g, " ").trim().replace(/(?<!\\)\|/g, "\\|");
    const rows = [...el.querySelectorAll("tr")].map((tr) => [...tr.children].map(cell));
    if (!rows.length) return "";
    const width = Math.max(...rows.map((r) => r.length));
    // Markdown requires a header row, so use an empty one if there is none.
    if (!el.querySelector("th")) rows.unshift([]);
    const line = (r) => "| " + Array.from({ length: width }, (_, i) => r[i] || " ").join(" | ") + " |";
    return [line(rows[0]), "|" + " --- |".repeat(width), ...rows.slice(1).map(line)].join("\n");
  }

  const indent = (s, by) => s.replace(/\n(?=[^\n])/g, "\n" + " ".repeat(by));

  function list(el, ctx) {
    let n = parseInt(el.getAttribute("start") || "1", 10);
    return [...el.children].map((li) => {
      const mark = el.tagName === "OL" ? `${n++}. ` : "- ";
      return mark + indent(tidy(inline(li, ctx)), mark.length);
    }).join("\n");
  }

  function one(node, ctx) {
    if (node.nodeType !== 1) return "";
    const tag = node.tagName.toUpperCase();
    const block = (s) => `\n\n${s}\n\n`;
    switch (tag) {
      case "SCRIPT": case "STYLE": case "BUTTON": return "";
      case "HR": return block("---");
      case "STRONG": case "B": return wrap(inline(node, ctx), "**");
      case "EM": case "I": return wrap(inline(node, ctx), "*");
      case "DEL": case "S": return wrap(inline(node, ctx), "~~");
      case "SUB": case "SUP": {
        const t = tag.toLowerCase();
        return `<${t}>${inline(node, ctx)}</${t}>`;
      }
      case "CODE": return codeSpan(node.textContent, ctx);
      case "IMG": return image(node, ctx);
      case "A": {
        const label = inline(node, ctx);
        const href = node.getAttribute("href");
        if (!href || /^(javascript:|#)/i.test(href) || !label.trim()) return label;
        // WebLab links an image to itself for zooming; keep only the image.
        if (node.querySelector("img")) return label;
        return `[${label}](${new URL(href, ctx.base).href.replace(/[()\s]/g, encodeURIComponent)})`;
      }
      case "PRE": {
        const code = node.querySelector("code");
        const lang = ((code || node).className.match(/(?:language|lang)-([\w+#-]+)/) || [])[1] || "";
        return block(fence(node.textContent, lang));
      }
      case "UL": case "OL": return block(list(node, ctx));
      case "TABLE": return block(table(node, ctx));
      case "BLOCKQUOTE": return block(tidy(inline(node, ctx)).replace(/^/gm, "> "));
    }
    if (/^H[1-6]$/.test(tag)) {
      const level = Math.min(6, Number(tag[1]) + (ctx.shift || 0));
      return block("#".repeat(level) + " " + inline(node, ctx).replace(/\s+/g, " ").trim());
    }
    // A paragraph that merely starts with ">", "#", "-" or "1." is not a quote, heading or list.
    if (tag === "P") {
      return block(inline(node, ctx).replace(/^\s*(?=(?:>|#{1,6}\s|[-+]\s))/, "\\").replace(/^\s*(\d+)([.)])(?=\s)/, "$1\\$2"));
    }
    return BLOCK.has(tag) ? block(inline(node, ctx)) : inline(node, ctx);
  }

  /* Clean up blank lines and stray spaces, leaving fenced code untouched. */
  function tidy(md) {
    return md.split(/(^ *(`{3,})[^\n]*\n[\s\S]*?\n *\2 *$)/gm)
      // split() also returns the captured fence marks: every third item
      .filter((_, i) => i % 3 !== 2)
      .map((part, i) => i % 2 ? part : part
        .replace(/[ \t]+$/gm, (s) => (s.length >= 2 && !s.includes("\t") ? "  " : ""))
        .replace(/^ (?=\S)/gm, "")
        .replace(/^ +$/gm, "")
        .replace(/ *\n{2,}/g, "\n\n"))
      .join("").trim();
  }

  /* ctx: base (page URL), images (Map src -> data URI), under (level of the
     heading above, so headings inside a question nest beneath it). */
  function convert(el, ctx) {
    const levels = [...el.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => Number(h.tagName[1]));
    const shift = levels.length ? (ctx.under || 0) + 1 - Math.min(...levels) : 0;
    return tidy(inline(el, { ...ctx, shift }));
  }

  return { convert, fence, escapeText, indent };
})();
