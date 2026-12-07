// The progress board (#/dag): the dependency graph coloured by status, with a side panel.
// Arrows go from a dependency down to what uses it. `#/dag?n=<id>` selects a node.
import cytoscape from "cytoscape";
import dagre from "cytoscape-dagre";

import { chapters } from "./book.js";
import { ancestors, depsMap, nodeById, nodes, nodeStatus, STATUSES, statusCounts, statusLabel } from "./data.js";
import { tr } from "./i18n.js";
import { escapeHTML } from "./markdown.js";
import { createPanel, nodeLink, progressHTML } from "./node-card.js";
import { transitiveReduction } from "./graph-model.js";
import { replaceParams } from "./route.js";
import { site } from "./site.js";

cytoscape.use(dagre);

// Choices kept across re-renders (language, theme).
const state = { chapter: "", onlyGoal: false, reduce: true, focus: null };

const visualLength = label => [...label].reduce((sum, char) => sum + (/[⺀-￯]/.test(char) ? 12 : 6.6), 0);
function mix(a, b, share) {
  const parse = hex => (/^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : null);
  const x = parse(a), y = parse(b);
  if (!x || !y) return b;
  return `#${x.map((v, i) => Math.round(v * (1 - share) + y[i] * share).toString(16).padStart(2, "0")).join("")}`;
}

/** The ids shown with the current filters. */
function visibleIds() {
  let ids = nodes.map(node => node.id);
  if (state.chapter) {
    const chapter = chapters.find(entry => entry.id === state.chapter);
    const own = (chapter?.sections ?? []).filter(entry => entry.kind === "node").map(entry => entry.key);
    const keep = new Set(own.flatMap(id => [id, ...(depsMap.get(id) ?? [])]));
    ids = ids.filter(id => keep.has(id));
  }
  if (state.onlyGoal && nodeById.has(site.goal)) {
    const keep = new Set([site.goal, ...ancestors(site.goal)]);
    ids = ids.filter(id => keep.has(id));
  }
  return ids;
}

function mountGraph(container, ids, { onTap }) {
  const css = getComputedStyle(document.documentElement);
  const v = name => css.getPropertyValue(name).trim();
  const surface = v("--surface") || "#ffffff", ink = v("--text") || "#1b232b", edge = v("--edge") || "#999999", copper = v("--accent-2") || "#a14f1a";
  const shown = new Set(ids);
  const edges = state.reduce ? transitiveReduction(depsMap, ids) : new Map(ids.map(id => [id, (depsMap.get(id) ?? []).filter(dep => shown.has(dep))]));
  const elements = ids.map(id => {
    const node = nodeById.get(id), status = nodeStatus(id), color = v(`--st-${status}`) || "#888888";
    const width = Math.min(170, Math.max(70, visualLength(node.title) + 24));
    const lines = Math.ceil(visualLength(node.title) / 150);
    return {
      data: { id, label: node.title, width, height: lines * 16 + 18, border: color, fill: mix(surface, color, status === "certified" ? 0.34 : 0.16) },
      classes: [status, node.kind === "definition" ? "definition" : "", id === site.goal ? "goal" : ""].filter(Boolean).join(" "),
    };
  });
  for (const [id, deps] of edges) for (const dep of deps) elements.push({ data: { id: `${dep}->${id}`, source: dep, target: id } });

  const cy = cytoscape({
    container, elements, minZoom: 0.15, maxZoom: 2.5, wheelSensitivity: 0.25,
    style: [
      { selector: "node", style: {
        shape: "rectangle", width: "data(width)", height: "data(height)", label: "data(label)",
        "font-size": 12, "text-wrap": "wrap", "text-max-width": 150, "text-valign": "center", "text-halign": "center",
        color: ink, "background-color": "data(fill)", "border-width": 2, "border-color": "data(border)",
      } },
      { selector: "node.definition", style: { shape: "round-rectangle" } },
      { selector: "node.planned", style: { "border-style": "dashed" } },
      { selector: "node.informal", style: { "border-style": "dotted" } },
      { selector: "node.goal", style: { "border-width": 5 } },
      { selector: "edge", style: { width: 1.3, "curve-style": "bezier", "line-color": edge, "target-arrow-color": edge, "target-arrow-shape": "triangle", "arrow-scale": 0.8 } },
      { selector: ".faded", style: { opacity: 0.15 } },
      { selector: "edge.lit", style: { width: 2.2, "line-color": copper, "target-arrow-color": copper } },
      { selector: "node.picked", style: { "underlay-color": copper, "underlay-opacity": 0.25, "underlay-padding": 6 } },
    ],
    layout: { name: "dagre", rankDir: "TB", nodeSep: 18, rankSep: 48, fit: true, padding: 24 },
  });
  if (cy.zoom() > 1.2) { cy.zoom(1.2); cy.center(); }
  cy.on("tap", "node", event => onTap(event.target.id()));
  cy.on("tap", event => { if (event.target === cy) onTap(null); });
  cy.on("mouseover", "node", () => { container.style.cursor = "pointer"; });
  cy.on("mouseout", "node", () => { container.style.cursor = ""; });

  const dimStatus = () => {
    cy.nodes().removeClass("faded");
    if (state.focus) cy.nodes().filter(node => !node.hasClass(state.focus)).addClass("faded");
  };
  return {
    highlight(id) {
      cy.elements().removeClass("faded lit picked");
      const node = id ? cy.getElementById(id) : cy.collection();
      if (node.empty()) { dimStatus(); return; }
      const related = node.predecessors().union(node.successors()).union(node);
      cy.elements().not(related).addClass("faded");
      node.predecessors("edge").addClass("lit");
      node.addClass("picked");
      const { x, y } = node.renderedPosition();
      if (x < 0 || y < 0 || x > cy.width() || y > cy.height()) cy.animate({ center: { eles: node } }, { duration: 250 });
    },
    dimStatus,
    fit: () => cy.animate({ fit: { eles: cy.elements(), padding: 24 } }, { duration: 200 }),
    zoom: factor => cy.animate({ zoom: { level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } } }, { duration: 150 }),
    destroy: () => cy.destroy(),
  };
}

/** The panel when nothing is selected: how to read the board, then the nodes by status. */
function panelHome() {
  const order = ["stated", "planned", "proved", "certified", "defined", "library", "informal"];
  const groups = order.map(status => {
    const list = nodes.filter(node => nodeStatus(node.id) === status);
    if (!list.length) return "";
    return `<section class="card-sec"><h4><span class="dot st-${status}"></span>${escapeHTML(statusLabel(status))} <small>${list.length}</small></h4><ul class="card-list">${list.map(node => `<li>${nodeLink(node.id)}</li>`).join("")}</ul></section>`;
  }).join("");
  return `<div class="panel-home">
    <h3>${tr("怎么读这张图", "How to read this board")}</h3>
    <p class="small">${tr("每个点是一条陈述，箭头从依赖指向用到它的结论，主定理在最下面。颜色是 Lean 里的状态；点一个节点看它的陈述、依赖与 Lean 声明，并高亮它的上下游。", "Each box is a statement; arrows go from a dependency to what uses it, with the main theorem at the bottom. Colours give the status in Lean. Click a node to see its statement, dependencies and Lean declarations, and to highlight what it rests on and what rests on it.")}</p>
    <p class="small muted">${tr("下面先列还要做的：已陈述（待证明），再是未开始。", "Below, what is left to do comes first: stated (to be proved), then not started.")}</p>
    ${groups}
  </div>`;
}

export function viewDag(app, params) {
  const counts = statusCounts();
  const legend = STATUSES.map(status => `<button type="button" class="legend-item${state.focus === status ? " active" : ""}${state.focus && state.focus !== status ? " off" : ""}" data-legend="${status}"><span class="dot st-${status}"></span>${escapeHTML(statusLabel(status))} <small>${counts[status]}</small></button>`).join("");
  const options = chapters.map(chapter => `<option value="${chapter.id}"${state.chapter === chapter.id ? " selected" : ""}>${escapeHTML(`${chapter.number}. ${chapter.title}`)}</option>`).join("");
  app.innerHTML = `<div class="page wide dag">
    <div class="dag-head">
      ${progressHTML(counts)}
      <div class="legend">${legend}</div>
      <div class="dag-controls">
        <button type="button" class="button small" data-fit>${tr("适应窗口", "Fit")}</button>
        <button type="button" class="button small" data-zoom="1.25" aria-label="${tr("放大", "Zoom in")}">+</button>
        <button type="button" class="button small" data-zoom="0.8" aria-label="${tr("缩小", "Zoom out")}">−</button>
        <select data-chapter aria-label="${tr("按章筛选", "Filter by chapter")}"><option value="">${tr("全部章节", "All chapters")}</option>${options}</select>
        <label><input type="checkbox" data-only-goal${state.onlyGoal ? " checked" : ""}> ${tr("只看主定理的上游", "Only ancestors of the goal")}</label>
        <label><input type="checkbox" data-reduce${state.reduce ? " checked" : ""}> ${tr("隐去可传递推出的边", "Hide transitive edges")}</label>
      </div>
    </div>
    <div class="dag-body">
      <div class="dag-graph" data-graph></div>
      <aside class="side-panel" data-panel></aside>
    </div>
  </div>`;
  const q = selector => app.querySelector(selector);
  let graph = null, panel = null;
  const draw = () => {
    graph?.destroy();
    graph = mountGraph(q("[data-graph]"), visibleIds(), { onTap: id => (id ? panel.show(id) : panel.clear()) });
    graph.highlight(panel?.current);
  };
  panel = createPanel(q("[data-panel]"), {
    home: panelHome,
    onShow: id => { graph?.highlight(id); replaceParams(id ? { n: id } : {}); },
  });
  draw();
  if (nodeById.has(params.get("n"))) panel.show(params.get("n"));

  q("[data-fit]").addEventListener("click", () => graph.fit());
  for (const button of app.querySelectorAll("[data-zoom]")) button.addEventListener("click", () => graph.zoom(Number(button.dataset.zoom)));
  q("[data-chapter]").addEventListener("change", event => { state.chapter = event.target.value; draw(); });
  q("[data-only-goal]").addEventListener("change", event => { state.onlyGoal = event.target.checked; draw(); });
  q("[data-reduce]").addEventListener("change", event => { state.reduce = event.target.checked; draw(); });
  q(".legend").addEventListener("click", event => {
    const button = event.target.closest("[data-legend]");
    if (!button) return;
    state.focus = state.focus === button.dataset.legend ? null : button.dataset.legend;
    for (const item of app.querySelectorAll("[data-legend]")) {
      item.classList.toggle("active", state.focus === item.dataset.legend);
      item.classList.toggle("off", Boolean(state.focus) && state.focus !== item.dataset.legend);
    }
    panel.clear();
    graph.dimStatus();
  });
  return () => graph?.destroy();
}
