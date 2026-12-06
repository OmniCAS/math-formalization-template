// The shell: top bar, search, language and theme, the router, and the home page.
import "katex/dist/katex.min.css";
import "./styles.css";

import { parts, viewChapter, viewContents, viewNode, viewPage } from "./book.js";
import { viewDag } from "./dag.js";
import { kindLabel, nodeById, nodeStatus, searchNodes, statusCounts } from "./data.js";
import { applyLang, lang, setLang, text, tr } from "./i18n.js";
import { viewLean } from "./lean-view.js";
import { escapeHTML, mathText, renderMarkdown } from "./markdown.js";
import { progressHTML, statusDot } from "./node-card.js";
import { viewPaper, viewPapers } from "./papers.js";
import { parseHash } from "./route.js";
import { site } from "./site.js";

const app = document.querySelector("#app");
const $ = selector => document.querySelector(selector);
const NAV = [
  ["home", "#/", () => tr("总览", "Overview")],
  ["book", "#/book", () => tr("正文", "Book")],
  ["dag", "#/dag", () => tr("进展", "Progress")],
  ["papers", "#/papers", () => tr("论文", "Papers")],
  ["lean", "#/lean", () => "Lean"],
];
const SECTION_OF_ROUTE = { home: "home", book: "book", n: "book", p: "book", dag: "dag", papers: "papers", paper: "papers", lean: "lean" };
const resolve = id => (nodeById.has(id) ? { title: nodeById.get(id).title, href: `#/n/${id}` } : null);

function viewHome() {
  const goal = nodeById.get(site.goal);
  const steps = (site.mainline ?? []).filter(id => nodeById.has(id)).map(id => {
    const node = nodeById.get(id);
    return `<li class="step"><a href="#/n/${id}">
      <span class="step-head">${statusDot(nodeStatus(id), node.kind)}<span class="muted small">${escapeHTML(kindLabel(node.kind))}</span><strong>${mathText(node.title)}</strong></span>
      <span class="step-text">${mathText(node.statement)}</span></a></li>`;
  }).join("");
  const contents = parts.map(part => `<div class="home-part"><h3>${escapeHTML(`${part.label} · ${part.title}`)}</h3><ul>${part.chapters.map(chapter =>
    `<li><a href="${chapter.href}"><span class="num">${chapter.number}</span>${mathText(chapter.title)}</a> <span class="muted small">${tr(`${chapter.sections.length} 节`, `${chapter.sections.length} section${chapter.sections.length === 1 ? "" : "s"}`)}</span></li>`).join("")}</ul></div>`).join("");
  return `<div class="page home">
    <p class="kicker">${escapeHTML(text(site.tagline))}</p>
    <h1>${escapeHTML(text(site.title))}</h1>
    ${goal ? `<div class="statement goal"><div class="goal-label">${escapeHTML(kindLabel(goal.kind))} · <a href="#/n/${goal.id}">${mathText(goal.title)}</a></div>${mathText(goal.statement)}</div>` : ""}
    <div class="prose">${renderMarkdown(text(site.about), resolve).html}</div>
    ${progressHTML(statusCounts())}
    <div class="actions">
      <a class="button primary" href="#/book">${tr("正文", "Read the book")}</a>
      <a class="button" href="#/dag">${tr("进展图", "Progress board")}</a>
      <a class="button" href="#/papers">${tr("论文", "Papers")}</a>
      <a class="button" href="#/lean">Lean</a>
    </div>
    ${steps ? `<h2>${tr("主线", "The main line")}</h2><ol class="steps">${steps}</ol>` : ""}
    <h2>${tr("目录", "Contents")}</h2>${contents}
  </div>`;
}

const notFound = () => `<div class="page narrow"><h1>${tr("没有这个页面", "Page not found")}</h1><p><a href="#/">${tr("回到总览", "Back to the overview")}</a></p></div>`;

let teardown = null;
function render() {
  teardown?.();
  teardown = null;
  const route = parseHash(location.hash);
  for (const link of document.querySelectorAll("[data-nav] a")) link.classList.toggle("active", link.dataset.section === SECTION_OF_ROUTE[route.name]);
  document.body.dataset.route = route.name;
  const html = {
    home: () => viewHome(),
    book: () => (route.arg ? viewChapter(route.arg) : viewContents()),
    n: () => viewNode(route.arg),
    p: () => viewPage(route.arg),
    papers: () => viewPapers(),
    lean: () => viewLean(),
  }[route.name];
  if (html) app.innerHTML = html() ?? notFound();
  else if (route.name === "dag") teardown = viewDag(app, route.params);
  else if (route.name === "paper") {
    const result = viewPaper(app, route.arg, route.params);
    if (!result) app.innerHTML = notFound();
    else if (typeof result === "function") teardown = result;
  } else app.innerHTML = notFound();
  document.title = `${text(site.title)} · ${text(site.tagline)}`;
  window.scrollTo(0, 0);
}

function chrome() {
  $("[data-site-title]").textContent = text(site.title);
  $("[data-site-tagline]").textContent = text(site.tagline);
  $("[data-nav]").innerHTML = NAV.map(([section, href, label]) => `<a href="${href}" data-section="${section}">${label()}</a>`).join("");
  $("[data-search]").placeholder = tr("搜索节点…", "Search nodes…");
  $("[data-lang]").textContent = lang === "en" ? "中文" : "EN";
  $("[data-lang]").title = tr("Switch to English", "切换到中文");
  $("[data-theme]").title = tr("浅色 / 深色", "Light / dark");
  $("[data-github]").href = `https://github.com/${site.repository}`;
}

/* ---------------------------------------------------------------- search */

const searchInput = $("[data-search]"), searchBox = $("[data-search-results]");
function showResults() {
  const hits = searchNodes(searchInput.value).slice(0, 12);
  searchBox.hidden = !searchInput.value.trim();
  searchBox.innerHTML = hits.length
    ? hits.map(node => `<a href="#/n/${node.id}">${statusDot(nodeStatus(node.id), node.kind)}<span><strong>${mathText(node.title)}</strong><small>${mathText(node.statement)}</small></span></a>`).join("")
    : `<p class="muted small">${tr("没有匹配的节点。", "No matching node.")}</p>`;
}
searchInput.addEventListener("input", showResults);
searchInput.addEventListener("focus", () => { if (searchInput.value.trim()) showResults(); });
searchInput.addEventListener("keydown", event => {
  if (event.key === "Enter") searchBox.querySelector("a")?.click();
  if (event.key === "Escape") { searchBox.hidden = true; searchInput.blur(); }
});
searchBox.addEventListener("click", event => { if (event.target.closest("a")) { searchBox.hidden = true; searchInput.value = ""; } });
document.addEventListener("click", event => { if (!event.target.closest(".search")) searchBox.hidden = true; });
document.addEventListener("keydown", event => {
  if (event.key === "/" && !event.target.closest("input, textarea, select")) { event.preventDefault(); searchInput.focus(); }
});

/* ---------------------------------------------------------------- page-wide behaviour */

document.addEventListener("click", event => {
  const scroll = event.target.closest("[data-scroll]");
  if (scroll) document.getElementById(scroll.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const book = document.querySelector(".page.book");
  if (event.target.closest("[data-toc-toggle]")) book?.classList.toggle("toc-open");
  else if (book?.classList.contains("toc-open") && !event.target.closest(".book-left")) book.classList.remove("toc-open");
});

$("[data-theme]").addEventListener("click", () => {
  const root = document.documentElement;
  const dark = root.dataset.theme === "dark" || (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("site-theme", root.dataset.theme); } catch {}
  if (parseHash(location.hash).name === "dag") render();
});
$("[data-lang]").addEventListener("click", () => setLang(lang === "en" ? "zh" : "en"));
document.addEventListener("site-lang-change", () => { chrome(); render(); });

applyLang();
chrome();
window.addEventListener("hashchange", render);
render();
