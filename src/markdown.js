// Markdown with formulas (\( \), \[ \]) rendered by KaTeX, and node links [[id]] / [[id|text]].
import katex from "katex";
import MarkdownIt from "markdown-it";

const markdown = new MarkdownIt({ html: false, linkify: true, typographer: false });
markdown.linkify.set({ fuzzyLink: false });

export function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formulaHTML(tex, displayMode) {
  const html = katex.renderToString(tex.trim(), { displayMode, throwOnError: false, strict: "ignore", trust: false, output: "htmlAndMathml" });
  return displayMode ? `<div class="math-display">${html}</div>` : `<span class="math-inline">${html}</span>`;
}

/** Plain text with formulas (titles, statements in lists, table cells): no links, no blocks. */
export function mathText(source) {
  let result = "", offset = 0;
  const value = String(source ?? "");
  for (const match of value.matchAll(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g)) {
    result += escapeHTML(value.slice(offset, match.index));
    result += formulaHTML(match[0].slice(2, -2), false);
    offset = match.index + match[0].length;
  }
  return result + escapeHTML(value.slice(offset));
}

/**
 * Markdown → { html, headings }. `resolve(id)` gives { title, href } for `[[id]]`; the h2 headings
 * get ids (sec-1, sec-2, …) and are returned for the outline.
 */
export function renderMarkdown(source, resolve) {
  const stash = [];
  const keep = value => { stash.push(value); return `SITESTASH${stash.length - 1}X`; };
  let prepared = String(source ?? "")
    .replace(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[ \t]*(?=\n|$)/g, keep)
    .replace(/`+[^`\n]*`+/g, keep);
  const formulas = [];
  const math = display => value => {
    formulas.push(formulaHTML(value.slice(2, -2), display));
    const token = `SITEMATH${formulas.length - 1}X`;
    return display ? `\n\n${token}\n\n` : token;
  };
  prepared = prepared
    .replace(/\\\[[\s\S]*?\\\]/g, math(true))
    .replace(/\\\([\s\S]*?\\\)/g, math(false))
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, rawId, label) => {
      const id = rawId.trim();
      const target = resolve?.(id);
      return `[${(label ?? target?.title ?? id).replace(/([[\]\\])/g, "\\$1")}](${target?.href ?? `#/n/${id}`})`;
    });
  prepared = prepared.replace(/SITESTASH(\d+)X/g, (_, index) => stash[index]);
  let html = markdown.render(prepared);
  html = html.replace(/<p>SITEMATH(\d+)X<\/p>\n?/g, (_, index) => formulas[index]).replace(/SITEMATH(\d+)X/g, (_, index) => formulas[index]);
  const headings = [];
  html = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, inner) => {
    const id = `sec-${headings.length + 1}`;
    headings.push({ id, html: inner });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html, headings };
}
