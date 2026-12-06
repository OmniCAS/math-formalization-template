// The papers (#/papers) and the reader (#/paper/<id>?p=<n>): the PDF on the left, a panel on
// the right with the nodes on the page in view and all nodes by page. Nodes open in the panel.
import { citationCount, nodesInPaper, paperById, papers, paperUrl } from "./data.js";
import { tr } from "./i18n.js";
import { escapeHTML } from "./markdown.js";
import { createPanel, nodeLink } from "./node-card.js";
import { replaceParams } from "./route.js";

const GROUPS = [
  ["own", () => tr("本项目的论文", "This project's paper")],
  ["source", () => tr("被形式化的原文", "The text being formalized")],
  ["reference", () => tr("参考文献", "References")],
];

function meta(paper) {
  const licence = paper.license ? `${tr("许可：", "Licence: ")}${paper.license_url ? `<a href="${escapeHTML(paper.license_url)}" target="_blank" rel="noopener">${escapeHTML(paper.license)}</a>` : escapeHTML(paper.license)}` : "";
  return `<p class="muted small">${[escapeHTML(paper.authors ?? ""), escapeHTML(paper.venueText ?? ""), licence].filter(Boolean).join(" · ")}</p>`;
}

function buttons(paper, { read = true } = {}) {
  return `<div class="actions">
    ${paper.file && read ? `<a class="button small primary" href="#/paper/${paper.id}">${tr("阅读", "Read")}</a>` : ""}
    ${paper.file ? `<a class="button small" href="${paperUrl(paper)}" download>${tr("下载", "Download")}</a>` : ""}
    ${paper.url ? `<a class="button small" href="${escapeHTML(paper.url)}" target="_blank" rel="noopener">${tr("外部链接", "External link")} ↗</a>` : ""}
  </div>`;
}

export function viewPapers() {
  const groups = GROUPS.map(([role, title]) => {
    const list = papers.filter(paper => paper.role === role);
    if (!list.length) return "";
    return `<section><h2>${title()}</h2>${list.map(paper => `<article class="paper-entry">
      <h3>${paper.file ? `<a href="#/paper/${paper.id}">${escapeHTML(paper.title)}</a>` : escapeHTML(paper.title)}</h3>
      ${meta(paper)}
      <p class="small">${tr(`${citationCount(paper)} 个节点引用`, `Cited by ${citationCount(paper)} node${citationCount(paper) === 1 ? "" : "s"}`)}${paper.file ? "" : ` · <a href="#/paper/${paper.id}">${tr("书目与引用它的节点", "Details and citing nodes")}</a>`}</p>
      ${buttons(paper)}
    </article>`).join("")}</section>`;
  }).join("");
  const empty = `<p class="quiet-note">${tr("还没有登记文献。在 content/papers.yaml 里登记被形式化的原文；论文写出来之后，再登记本项目的论文。", "No paper is listed yet. List the text being formalized in content/papers.yaml, and this project's paper once it is written.")}</p>`;
  return `<div class="page narrow papers"><h1>${tr("论文", "Papers")}</h1>${groups || empty}</div>`;
}

/** The list of nodes placed in the paper, by page; page numbers turn the PDF when it is shown. */
function byPageHTML(entries, withReader) {
  if (!entries.length) return `<p class="muted small">${tr("还没有节点指向这份文献。", "No node points to this paper yet.")}</p>`;
  return `<ul class="card-list by-page">${entries.map(entry => `<li>${entry.page ? (withReader ? `<button type="button" class="page-num" data-goto="${entry.page}">${tr(`第 ${entry.page} 页`, `p. ${entry.page}`)}</button>` : `<span class="page-num">${tr(`第 ${entry.page} 页`, `p. ${entry.page}`)}</span>`) : `<span class="page-num">—</span>`}${nodeLink(entry.node.id)}${entry.ref ? `<span class="muted small">${escapeHTML(entry.ref)}</span>` : ""}</li>`).join("")}</ul>`;
}

function onPageHTML(entries, page) {
  const here = entries.filter(entry => entry.page === page);
  return `<h4>${tr(`本页上的节点 · 第 ${page} 页`, `Nodes on this page · p. ${page}`)}</h4>${here.length
    ? `<ul class="card-list">${here.map(entry => `<li>${nodeLink(entry.node.id)}${entry.ref ? ` <span class="muted small">${escapeHTML(entry.ref)}</span>` : ""}</li>`).join("")}</ul>`
    : `<p class="muted small">${tr("这一页上没有登记的节点。", "No node is registered on this page.")}</p>`}`;
}

export function viewPaper(app, id, params) {
  const paper = paperById.get(id);
  if (!paper) return false;
  const entries = nodesInPaper(paper);
  let page = Math.max(1, Number(params.get("p")) || 1);
  const header = `<div class="crumbs"><a href="#/papers">${tr("论文", "Papers")}</a> › ${escapeHTML(paper.citeText)}</div>
    <h2 class="reader-title">${escapeHTML(paper.title)}</h2>${meta(paper)}${buttons(paper, { read: false })}`;
  if (!paper.file) {
    app.innerHTML = `<div class="page narrow">${header}<p class="quiet-note">${tr("本站没有托管这份文献的文件，只列书目信息。", "This site does not host a file of this paper; only the bibliographic data is listed.")}</p>
      <h3>${tr("引用它的节点", "Nodes citing it")}</h3>${byPageHTML(entries, false)}</div>`;
    return true;
  }
  app.innerHTML = `<div class="page wide reader">
    <section class="reader-main"><div data-reader></div></section>
    <aside class="side-panel reader-panel"><div class="reader-head">${header}</div><div data-panel></div></aside>
  </div>`;
  let reader = null;
  const panelHost = app.querySelector("[data-panel]");
  const panel = createPanel(panelHost, {
    home: () => `<div data-on-page>${onPageHTML(entries, page)}</div><h4>${tr("全部节点（按页）", "All nodes by page")}</h4>${byPageHTML(entries, true)}`,
  });
  app.querySelector(".reader-panel").addEventListener("click", event => {
    const goto = event.target.closest("[data-goto]");
    const same = event.target.closest(`a[data-paper="${paper.id}"][data-page]`);
    if (!goto && !same) return;
    event.preventDefault();
    reader?.goTo(Number((goto ?? same).dataset.goto ?? same.dataset.page));
  });
  import("./paper-reader.js").then(({ mountPaperReader }) => {
    const host = app.querySelector("[data-reader]");
    if (!host) return;
    reader = mountPaperReader(host, {
      url: paperUrl(paper),
      initialPage: page,
      onPage: number => {
        page = number;
        replaceParams({ p: number });
        const box = panelHost.querySelector("[data-on-page]");
        if (box) box.innerHTML = onPageHTML(entries, page);
      },
      onOriginal: number => window.open(`${paperUrl(paper)}#page=${number}`, "_blank", "noopener"),
    });
  });
  return () => reader?.destroy();
}
