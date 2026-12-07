// The book (正文): content/book.yaml gives parts, chapters and sections; everything else is derived
// here: the numbers (chapters 1, 2, 3… continuously; sections "chapter.section"), the reading
// order, previous/next, breadcrumbs and the table of contents in the left column.
//
// Routes: #/book (the introduction; the table of contents when the book has none),
// #/book/<chapter>, #/n/<node> and #/p/<page> (sections).
import yaml from "js-yaml";

import bookSource from "../content/book.yaml?raw";
import { nodeById, nodes, nodeStatus, pageBody } from "./data.js";
import { text, tr } from "./i18n.js";
import { escapeHTML, mathText, renderMarkdown } from "./markdown.js";
import { nodeChips, renderNodeCard, statusChip, statusDot } from "./node-card.js";

const book = yaml.load(bookSource) ?? {};
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const CHINESE = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];

export const parts = [];
export const chapters = [];
/** Every page of the book in reading order: { kind: "page"|"node"|"chapter", key, href, number, chapter }. */
export const readingOrder = [];

const pageEntry = (raw, number, chapter, href = `#/p/${raw.page}`) => ({ kind: "page", key: raw.page, href, number, chapter, get title() { return text(raw.title); } });
const nodeEntry = (id, number, chapter) => ({ kind: "node", key: id, href: `#/n/${id}`, number, chapter, get title() { return nodeById.get(id)?.title ?? id; } });

/** The introduction: the page a reader lands on at #/book. */
const intro = book.intro?.page ? pageEntry(book.intro, "", null, "#/book") : null;
if (intro) readingOrder.push(intro);
let chapterNumber = 0;
(book.parts ?? []).forEach((rawPart, partIndex) => {
  const part = {
    id: rawPart.id,
    get label() { return tr(`第${CHINESE[partIndex] ?? partIndex + 1}部分`, `Part ${ROMAN[partIndex] ?? partIndex + 1}`); },
    get title() { return text(rawPart.title); },
    chapters: [],
  };
  parts.push(part);
  for (const raw of rawPart.chapters ?? []) {
    const number = String(++chapterNumber);
    const chapter = {
      id: raw.id, part, number, kind: "chapter", key: raw.id, href: `#/book/${raw.id}`,
      get title() { return text(raw.title); },
      get intro() { return text(raw.intro); },
      get label() { return tr(`第 ${number} 章`, `Chapter ${number}`); },
      sections: [],
    };
    chapter.chapter = chapter;
    (raw.sections ?? []).forEach((entry, index) => {
      const at = `${number}.${index + 1}`;
      chapter.sections.push(typeof entry === "string" ? nodeEntry(entry, at, chapter) : pageEntry(entry, at, chapter));
    });
    part.chapters.push(chapter);
    chapters.push(chapter);
    readingOrder.push(chapter, ...chapter.sections);
  }
});
readingOrder.forEach((entry, index) => { entry.index = index; });

export const chapterById = new Map(chapters.map(chapter => [chapter.id, chapter]));
const byKey = new Map(readingOrder.filter(entry => entry.kind !== "chapter").map(entry => [`${entry.kind}:${entry.key}`, entry]));
export const sectionOfNode = id => byKey.get(`node:${id}`) ?? null;
export const sectionOfPage = name => byKey.get(`page:${name}`) ?? null;
/** Nodes that the table of contents does not place. */
export const unplacedNodes = () => nodes.filter(node => !sectionOfNode(node.id));

const resolve = id => (nodeById.has(id) ? { title: nodeById.get(id).title, href: `#/n/${id}` } : null);
const num = value => (value ? `<span class="num">${escapeHTML(value)}</span>` : "");

/** One entry of a list of sections: number, status dot, title. */
function entryLink(entry, current) {
  const node = entry.kind === "node" ? nodeById.get(entry.key) : null;
  const dot = node ? statusDot(nodeStatus(node.id)) : `<span class="dot none"></span>`;
  return `<a href="${entry.href}"${entry === current ? ' class="current" aria-current="page"' : ""}>${num(entry.number)}${dot}<span>${mathText(entry.title)}</span></a>`;
}

function tocHTML(current) {
  const currentChapter = current?.chapter ?? null;
  const unplaced = unplacedNodes();
  return `<nav class="toc" aria-label="${tr("目录", "Contents")}">
    ${intro ? entryLink(intro, current) : ""}
    ${parts.map(part => `<div class="toc-part"><div class="toc-part-title">${escapeHTML(`${part.label} · ${part.title}`)}</div>
      ${part.chapters.map(chapter => `<details class="toc-chapter"${chapter === currentChapter ? " open" : ""}>
        <summary><a href="${chapter.href}"${chapter === current ? ' class="current"' : ""}>${num(chapter.number)}<span>${mathText(chapter.title)}</span></a></summary>
        <ol>${chapter.sections.map(entry => `<li>${entryLink(entry, current)}</li>`).join("")}</ol>
      </details>`).join("")}</div>`).join("")}
    ${unplaced.length ? `<div class="toc-part"><div class="toc-part-title">${tr("未编入目录", "Not in the contents")}</div>
      ${unplaced.map(node => {
        const entry = nodeEntry(node.id, "", null);
        return entryLink(entry, current?.kind === "node" && current.key === node.id ? entry : null);
      }).join("")}</div>` : ""}
  </nav>`;
}

function crumbs(entry) {
  const items = [`<a href="#/book">${tr("正文", "Book")}</a>`];
  if (!entry) items.push(`<span>${tr("未编入目录", "Not in the contents")}</span>`);
  else if (entry.chapter) {
    items.push(`<span>${escapeHTML(entry.chapter.part.label)}</span>`);
    if (entry.kind !== "chapter") items.push(`<a href="${entry.chapter.href}">${escapeHTML(entry.chapter.label)}</a>`);
  }
  return `<div class="crumbs">${items.join(" › ")}</div>`;
}

function pager(entry) {
  if (!entry) return "";
  const link = (target, cls, label) => (target ? `<a class="${cls}" href="${target.href}"><small>${label}</small><span>${num(target.kind === "chapter" ? target.label : target.number)}${mathText(target.title)}</span></a>` : "<span></span>");
  return `<nav class="pager">${link(readingOrder[entry.index - 1], "prev", tr("← 上一节", "← Previous"))}${link(readingOrder[entry.index + 1], "next", tr("下一节 →", "Next →"))}</nav>`;
}

function frame(current, main, aside = "") {
  return `<div class="page book">
    <aside class="book-left">${tocHTML(current)}</aside>
    <article class="book-main"><button type="button" class="button small toc-button" data-toc-toggle>☰ ${tr("目录", "Contents")}</button>${main}</article>
    <aside class="book-right">${aside}</aside>
  </div>`;
}

function outline(headings) {
  if (!headings.length) return "";
  return `<section class="card-sec outline"><h4>${tr("本页提纲", "On this page")}</h4><ol>${headings.map(h => `<li><button type="button" class="link-button" data-scroll="${h.id}">${h.html}</button></li>`).join("")}</ol></section>`;
}

function bodyHTML(name, { prose = false } = {}) {
  const body = pageBody(name);
  if (!body) {
    const note = prose ? tr("本节正文尚未撰写。", "This section has not been written yet.")
      : tr("本节正文尚未撰写，目前只有陈述、依赖与出处。", "This section has not been written yet; for now it has the statement, the dependencies and the sources.");
    return { html: `<p class="quiet-note">${note}</p>`, headings: [] };
  }
  const { html, headings } = renderMarkdown(body.source, resolve);
  const note = body.fallback ? `<p class="quiet-note">${tr("", "This section has no English version yet; the Chinese text is shown.")}</p>` : "";
  return { html: `${note}<div class="prose">${html}</div>`, headings };
}

/**
 * #/book: the introduction, in the frame of the book (the contents are in the left column). A book
 * without an introduction opens on the whole table of contents, with the status of every section.
 */
export function viewBook() {
  if (intro) return viewPage(intro.key);
  const unplaced = unplacedNodes();
  return `<div class="page narrow contents">
    <h1>${tr("目录", "Contents")}</h1>
    ${parts.map(part => `<section><h2>${escapeHTML(`${part.label} · ${part.title}`)}</h2>
      ${part.chapters.map(chapter => `<h3><a href="${chapter.href}">${num(chapter.number)}${mathText(chapter.title)}</a></h3>
        <ol class="section-list">${chapter.sections.map(entry => `<li>${entryLink(entry)}</li>`).join("")}</ol>`).join("")}
    </section>`).join("")}
    ${unplaced.length ? `<section><h2>${tr("未编入目录", "Not in the contents")}</h2><ol class="section-list">${unplaced.map(node => `<li>${entryLink(nodeEntry(node.id, "", null))}</li>`).join("")}</ol></section>` : ""}
  </div>`;
}

/** #/book/<chapter>: title, introduction, sections with status and statement. */
export function viewChapter(id) {
  const chapter = chapterById.get(id);
  if (!chapter) return null;
  const sections = chapter.sections.map(entry => {
    const node = entry.kind === "node" ? nodeById.get(entry.key) : null;
    return `<li>${entryLink(entry)}${node ? `${statusChip(nodeStatus(node.id))}<div class="muted small">${mathText(node.statement)}</div>` : ""}</li>`;
  }).join("");
  return frame(chapter, `${crumbs(chapter)}
    <h1>${num(chapter.label)}${mathText(chapter.title)}</h1>
    ${chapter.intro ? `<div class="prose">${renderMarkdown(chapter.intro, resolve).html}</div>` : ""}
    <h2 class="small-heading">${tr("本章各节", "Sections")}</h2>
    <ol class="section-list detailed">${sections}</ol>
    ${pager(chapter)}`);
}

/** #/n/<id>: a node's section. */
export function viewNode(id) {
  const node = nodeById.get(id);
  if (!node) return null;
  const entry = sectionOfNode(id);
  const { html, headings } = bodyHTML(id);
  return frame(entry ?? { kind: "node", key: id, chapter: null }, `${crumbs(entry)}
    <h1>${num(entry?.number)}${mathText(node.title)}</h1>
    ${nodeChips(node)}
    <div class="statement">${mathText(node.statement)}</div>
    ${html}
    ${pager(entry)}`, `${outline(headings)}${renderNodeCard(id, { mode: "book" })}`);
}

/** #/p/<name>: a prose page of the book. */
export function viewPage(name) {
  const entry = sectionOfPage(name);
  if (!entry && !pageBody(name)) return null;
  const { html, headings } = bodyHTML(name, { prose: true });
  return frame(entry, `${entry === intro ? "" : crumbs(entry)}<h1>${num(entry?.number)}${mathText(entry?.title ?? name)}</h1>${html}${pager(entry)}`, outline(headings));
}
