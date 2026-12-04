"use strict";

// A small, safe Markdown renderer for Write's preview. Every character of the source is
// HTML-escaped first; only the tags made here reach the page, and links keep http(s) and
// mailto only. Covers what people write in notes: # headings, **bold**, *italic*, ~~strike~~,
// `code`, ``` fenced blocks, > quotes, - / 1. lists, - [ ] tasks, --- rules, [links](url),
// bare https:// links, and | tables |.
(function (root) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function safeUrl(url) {
    const u = String(url).trim();
    return /^(https?:\/\/|mailto:)/i.test(u) ? u : null;
  }

  // Inline spans on already-escaped text. Code spans are cut out first so nothing inside them
  // turns into formatting.
  function inline(text) {
    const codes = [];
    let s = esc(text).replace(/`([^`]+)`/g, (_m, c) => `\u0000${codes.push(c) - 1}\u0000`);
    s = s.replace(/!?\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (m, label, url) => {
      const href = safeUrl(url.replace(/&amp;/g, "&"));
      return href ? `<a href="${esc(href)}">${label || esc(href)}</a>` : label;
    });
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_m, pre, raw) => {
      const url = raw.replace(/[.,;:!?'"]+$/, "");
      return `${pre}<a href="${url}">${url}</a>${raw.slice(url.length)}`;
    });
    s = s
      .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_m, a, b) => `<strong>${a || b}</strong>`)
      .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>")
      .replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, "$1<em>$2</em>")
      .replace(/~~([^~]+)~~/g, "<del>$1</del>");
    return s.replace(/\u0000(\d+)\u0000/g, (_m, i) => `<code>${codes[Number(i)]}</code>`);
  }

  function table(rows) {
    const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    const head = cells(rows[0]);
    const align = cells(rows[1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-+:$/.test(c) ? "right" : ""));
    const td = (tag, c, i) => `<${tag}${align[i] ? ` style="text-align:${align[i]}"` : ""}>${inline(c)}</${tag}>`;
    return `<table><thead><tr>${head.map((c, i) => td("th", c, i)).join("")}</tr></thead><tbody>${rows
      .slice(2)
      .map((r) => `<tr>${cells(r).map((c, i) => td("td", c, i)).join("")}</tr>`)
      .join("")}</tbody></table>`;
  }

  function render(src) {
    const lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      let m;
      if (!line.trim()) { i += 1; continue; }
      if ((m = line.match(/^\s*(```|~~~)\s*([\w+-]*)/))) {
        const fence = m[1];
        const body = [];
        for (i += 1; i < lines.length && !lines[i].trim().startsWith(fence); i += 1) body.push(lines[i]);
        i += 1;
        out.push(`<pre><code${m[2] ? ` data-lang="${esc(m[2])}"` : ""}>${esc(body.join("\n"))}</code></pre>`);
        continue;
      }
      if ((m = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/))) {
        out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
        i += 1;
        continue;
      }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push("<hr>"); i += 1; continue; }
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1])) {
        const rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]);
        out.push(table(rows));
        continue;
      }
      if (/^\s*>/.test(line)) {
        const body = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ""));
        out.push(`<blockquote>${render(body.join("\n"))}</blockquote>`);
        continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
        const ordered = /^\s*\d/.test(line);
        const items = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          let text = lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, "");
          const depth = Math.floor(lines[i].match(/^\s*/)[0].length / 2);
          const task = text.match(/^\[([ xX])\]\s+/);
          if (task) text = text.slice(task[0].length);
          items.push(`<li${depth ? ` style="margin-left:${depth * 1.4}em"` : ""}${task ? ' class="task"' : ""}>${
            task ? `<input type="checkbox" disabled${task[1] === " " ? "" : " checked"}> ` : ""
          }${inline(text)}</li>`);
          i += 1;
        }
        out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
        continue;
      }
      const para = [];
      while (
        i < lines.length && lines[i].trim() &&
        !/^(#{1,6}\s|\s*(```|~~~)|\s*>|\s*([-*+]|\d+[.)])\s+|\s*\|.*\|\s*$)/.test(lines[i]) &&
        !/^\s*([-*_])(\s*\1){2,}\s*$/.test(lines[i])
      ) para.push(lines[i++]);
      out.push(`<p>${para.map(inline).join("<br>")}</p>`);
    }
    return out.join("\n");
  }

  const api = { render, inline, esc };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DeskMarkdown = api;
})(typeof window !== "undefined" ? window : globalThis);
