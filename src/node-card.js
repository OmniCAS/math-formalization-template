// The node card: one component for the book's right column, the dependency graph's panel and the
// paper reader's panel; and the side panel with its back stack. Content opened from a side panel
// opens in that panel (links carry `data-node`); only "open in the book" leaves the page.
import { formalization, kindLabel, kindNumber, nodeById, nodeStatus, ownPaper, paperById, paperLabel, PROGRESS_STATUSES, statusLabel } from "./data.js";
import { tr } from "./i18n.js";
import { escapeHTML, mathText } from "./markdown.js";
import { githubUrl, LEAN_DIR } from "./site.js";

const DEFINITION_KEYWORDS = new Set(["def", "structure", "inductive", "abbrev", "class", "instance", "opaque", "class inductive"]);

export const statusChip = status => `<span class="chip st st-${status}">${escapeHTML(statusLabel(status))}</span>`;
export const kindChip = kind => `<span class="chip kind">${escapeHTML(kindLabel(kind))}</span>`;
export const statusDot = status => `<span class="dot st-${status}" title="${escapeHTML(statusLabel(status))}"></span>`;

/** A link to a node: status dot and title; `data-node` lets a side panel keep it inside. */
export function nodeLink(id) {
  const node = nodeById.get(id);
  if (!node) return `<span class="missing">${escapeHTML(id)}</span>`;
  return `<a class="node-link" href="#/n/${id}" data-node="${id}">${statusDot(nodeStatus(id))}<span>${mathText(node.title)}</span></a>`;
}

/** The chips of a node: kind, status, and the status note. */
export function nodeChips(node) {
  return `<div class="chips">${kindChip(node.kind)}${statusChip(nodeStatus(node.id))}${node.note ? `<span class="status-note">${mathText(node.note)}</span>` : ""}</div>`;
}

/**
 * The progress bar over the nodes still to be proved or already proved (certified, proved,
 * stated, planned), with counts. Definitions are a separate figure next to it, not a segment;
 * library and informal nodes are mentioned in the caption.
 */
export function progressHTML(counts) {
  const parts = PROGRESS_STATUSES;
  const total = parts.reduce((sum, status) => sum + (counts[status] ?? 0), 0);
  const bar = parts.filter(status => counts[status]).map(status => `<span class="seg st-${status}" style="flex-grow:${counts[status]}" title="${escapeHTML(statusLabel(status))} ${counts[status]}"></span>`).join("");
  const keys = parts.map(status => `<span><span class="dot st-${status}"></span>${escapeHTML(statusLabel(status))} ${counts[status]}</span>`).join("");
  const extra = tr(`另有 ${counts.library} 个节点库中已有，${counts.informal} 个不形式化，不计入进度。`, `Not counted: ${counts.library} in the library, ${counts.informal} not to be formalized.`);
  return `<div class="progress">
    <div class="progress-bar" role="img" aria-label="${tr(`共 ${total} 个待形式化节点`, `${total} nodes to formalize`)}">${bar}</div>
    <div class="progress-keys">${keys}<span class="muted">/ ${total}</span>${counts.defined ? `<span class="progress-defs"><span class="dot st-defined"></span>${escapeHTML(tr(`定义 ${counts.defined} 条`, `${counts.defined} definition${counts.defined === 1 ? "" : "s"}`))}</span>` : ""}</div>
    <p class="muted small">${extra}</p>
  </div>`;
}

const section = (title, body) => (body ? `<section class="card-sec"><h4>${title}</h4>${body}</section>` : "");
const list = items => (items.length ? `<ul class="card-list">${items.map(item => `<li>${item}</li>`).join("")}</ul>` : "");

function leanHTML(node) {
  const decls = node.lean.map(name => {
    const decl = formalization.declarations?.[name];
    if (!decl || !decl.occurrences?.length) {
      return `<div class="decl"><div class="decl-head"><code>${escapeHTML(name)}</code>${statusChip("planned")}</div><p class="muted small">${tr("源码里还没有这个声明。", "This declaration is not in the sources yet.")}</p></div>`;
    }
    const isDef = DEFINITION_KEYWORDS.has(decl.keyword);
    const links = decl.occurrences.map(o => {
      const role = o.file.startsWith("Challenge/") ? tr("陈述", "Statement") : isDef ? tr("定义", "Definition") : tr("证明", "Proof");
      return `<a href="${githubUrl(`${LEAN_DIR}/${o.file}`, o.line)}" target="_blank" rel="noopener">${role} · ${escapeHTML(o.file)}:${o.line}${o.sorry ? " (sorry)" : ""} ↗</a>`;
    }).join("");
    return `<div class="decl">
      <div class="decl-head"><code>${escapeHTML(name)}</code>${statusChip(decl.status)}</div>
      ${decl.statement ? `<pre class="lean-code">${escapeHTML(decl.statement)}</pre>` : ""}
      <div class="decl-links">${links}${decl.config ? `<span class="muted">comparator: ${escapeHTML(decl.config)}</span>` : ""}</div>
    </div>`;
  }).join("");
  const library = list(node.library.map(entry => `<code>${escapeHTML(entry.name)}</code> <span class="muted small">${escapeHTML(entry.module ?? "")}</span>`));
  return decls + (library ? `${node.lean.length ? `<p class="muted small">${tr("用到的库中声明", "Library declarations used")}</p>` : ""}${library}` : "");
}

function paperHTML(node) {
  const items = [];
  const place = paperLabel(node);
  if (place && ownPaper) {
    items.push(`<a href="#/paper/${ownPaper.id}?p=${place.page}" data-paper="${ownPaper.id}" data-page="${place.page}">${escapeHTML(ownPaper.citeText)} · ${escapeHTML(kindNumber(node.kind, place.number))} · ${tr(`第 ${place.page} 页`, `p. ${place.page}`)}</a>`);
  }
  for (const source of node.sources) {
    const paper = paperById.get(source.paper);
    const label = `${escapeHTML(paper?.citeText ?? source.paper)}${source.ref ? ` · ${escapeHTML(source.ref)}` : ""}${source.page ? ` · ${tr(`第 ${source.page} 页`, `p. ${source.page}`)}` : ""}`;
    items.push(paper?.file && source.page ? `<a href="#/paper/${paper.id}?p=${source.page}" data-paper="${paper.id}" data-page="${source.page}">${label}</a>`
      : paper ? `<a href="#/paper/${paper.id}">${label}</a>` : label);
  }
  return list(items);
}

/**
 * The card of a node. mode "panel": the whole card (chips, title, statement, sections, the button
 * to the book); mode "book": only the sections (the page shows title and statement itself).
 */
export function renderNodeCard(id, { mode = "panel" } = {}) {
  const node = nodeById.get(id);
  if (!node) return `<p class="muted">${tr("没有这个节点：", "No such node: ")}<code>${escapeHTML(id)}</code></p>`;
  const head = mode === "panel" ? `
    <header class="card-head">
      ${nodeChips(node)}
      <h3>${mathText(node.title)}</h3>
      <div class="statement small-statement">${mathText(node.statement)}</div>
      <a class="button small" href="#/n/${id}">${tr("在正文中打开", "Open in the book")} →</a>
    </header>` : "";
  return `<div class="node-card ${mode}">
    ${head}
    ${section(tr("依赖", "Depends on"), list(node.deps.map(nodeLink)) || `<p class="muted small">${tr("无", "None")}</p>`)}
    ${section(tr("被引用", "Used by"), list(node.usedBy.map(nodeLink)) || `<p class="muted small">${tr("无", "None")}</p>`)}
    ${section("Lean", node.formalize === false ? `<p class="muted small">${tr("不打算形式化。", "Not to be formalized.")}</p>` : leanHTML(node) || `<p class="muted small">${tr("还没有对应的 Lean 声明。", "No Lean declaration yet.")}</p>`)}
    ${section(tr("论文", "Paper"), paperHTML(node))}
  </div>`;
}

/**
 * A side panel with a back stack. `home()` is the HTML shown when no node is open; `onShow(id)`
 * is called after each change (id null for home). Links with `data-node` inside open in the panel.
 */
export function createPanel(host, { home, onShow }) {
  const stack = [];
  function draw() {
    const id = stack.at(-1) ?? null;
    if (!id) host.innerHTML = home();
    else {
      const previous = stack.at(-2);
      const back = previous ? `← ${mathText(nodeById.get(previous)?.title ?? previous)}` : tr("← 返回", "← Back");
      host.innerHTML = `<div class="panel-bar"><button type="button" class="link-button" data-back>${back}</button></div>${renderNodeCard(id)}`;
    }
    host.scrollTop = 0;
    onShow?.(id);
  }
  host.addEventListener("click", event => {
    const link = event.target.closest("a[data-node]");
    if (link && host.contains(link) && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      api.show(link.dataset.node);
      return;
    }
    if (event.target.closest("[data-back]")) { stack.pop(); draw(); }
  });
  const api = {
    show(id) { if (nodeById.has(id) && stack.at(-1) !== id) stack.push(id); draw(); },
    clear() { stack.length = 0; draw(); },
    refresh: draw,
    get current() { return stack.at(-1) ?? null; },
  };
  draw();
  return api;
}
