// Everything the views read: the node table, the papers, the paper's labels, the Lean export and
// the body pages, with the seven statuses. Files are bundled by Vite (`?raw`, JSON, glob).
import yaml from "js-yaml";

import nodesSource from "../content/nodes.yaml?raw";
import papersSource from "../content/papers.yaml?raw";
import { reach } from "./graph-model.js";
import { text, tr } from "./i18n.js";

// Generated files: optional, so a fresh copy of the template builds before the first export.
const optional = files => Object.values(files)[0] ?? null;
export const formalization = optional(import.meta.glob("../lean/docs/formalization.json", { eager: true, import: "default" }))
  ?? { declarations: {}, nodes: {}, sorries: [], counts: {}, comparator: { fresh: false, configs: [] } };
export const labels = optional(import.meta.glob("../paper/labels.json", { eager: true, import: "default" }))?.labels ?? {};

const pageFiles = (files) => new Map(Object.entries(files).map(([file, source]) => [file.split("/").at(-1).replace(/\.md$/, ""), source]));
const zhPages = pageFiles(import.meta.glob("../content/book/*.md", { eager: true, query: "?raw", import: "default" }));
const enPages = pageFiles(import.meta.glob("../content/en/book/*.md", { eager: true, query: "?raw", import: "default" }));

/** The body of a page in the current language: { source, fallback } (fallback: zh shown in en), or null. */
export function pageBody(name) {
  const zh = zhPages.get(name), en = enPages.get(name);
  if (tr("zh", "en") === "en" && en) return { source: en, fallback: false };
  if (zh != null) return { source: zh, fallback: tr("zh", "en") === "en" };
  return en != null ? { source: en, fallback: false } : null;
}

/* ---------------------------------------------------------------- statuses and kinds */

export const STATUSES = ["certified", "proved", "defined", "stated", "planned", "library", "informal"];
/** The statuses the progress bar counts; definitions, library and informal nodes are reported apart. */
export const PROGRESS_STATUSES = ["certified", "proved", "stated", "planned"];
const STATUS_LABELS = {
  certified: ["已认证", "Certified"],
  proved: ["已证明", "Proved"],
  defined: ["已定义", "Defined"],
  stated: ["已陈述", "Stated"],
  planned: ["未开始", "Not started"],
  library: ["库中已有", "In the library"],
  informal: ["不形式化", "Not formalized"],
};
/** The label of a status. */
export const statusLabel = status => tr(...(STATUS_LABELS[status] ?? [status, status]));
const KINDS = {
  definition: ["定义", "Definition"], lemma: ["引理", "Lemma"], proposition: ["命题", "Proposition"],
  theorem: ["定理", "Theorem"], corollary: ["推论", "Corollary"], conjecture: ["猜想", "Conjecture"],
  example: ["例", "Example"], remark: ["注", "Remark"],
};
export const KIND_IDS = Object.keys(KINDS);
export const kindLabel = kind => tr(...(KINDS[kind] ?? [kind, kind]));
/** "Theorem 3.4" style label of a paper number for a node (the kind gives the word). */
export const kindNumber = (kind, number) => (KINDS[kind] ? `${KINDS[kind][1]} ${number}` : number);

/* ---------------------------------------------------------------- nodes */

export const nodes = (yaml.load(nodesSource).nodes ?? []).map((raw, order) => ({
  ...raw,
  raw,
  order,
  deps: raw.deps ?? [],
  sources: raw.sources ?? [],
  lean: raw.lean ?? [],
  library: raw.library ?? [],
  usedBy: [],
  get title() { return text(raw.title); },
  get statement() { return text(raw.statement); },
  get note() { return text(raw.note); },
}));
export const nodeById = new Map(nodes.map(node => [node.id, node]));
for (const node of nodes) for (const dep of node.deps) nodeById.get(dep)?.usedBy.push(node.id);
export const depsMap = new Map(nodes.map(node => [node.id, node.deps.filter(dep => nodeById.has(dep))]));

export const nodeStatus = id => formalization.nodes?.[id]?.status ?? "planned";
export const ancestors = id => reach(id, current => depsMap.get(current) ?? []);
export const descendants = id => reach(id, current => nodeById.get(current)?.usedBy ?? []);

/** Counts by status. */
export function statusCounts(ids = nodes.map(node => node.id)) {
  const counts = Object.fromEntries(STATUSES.map(status => [status, 0]));
  for (const id of ids) counts[nodeStatus(id)] = (counts[nodeStatus(id)] ?? 0) + 1;
  return counts;
}

/* ---------------------------------------------------------------- papers */

export const papers = (yaml.load(papersSource).papers ?? []).map(raw => ({
  ...raw,
  get citeText() { return text(raw.cite) || raw.title; },
  get venueText() { return text(raw.venue); },
}));
export const paperById = new Map(papers.map(paper => [paper.id, paper]));
export const ownPaper = papers.find(paper => paper.role === "own") ?? null;
export const paperUrl = paper => `./papers/${encodeURIComponent(paper.file)}`;

/** The place of a node in the project's paper: { page, number } or null. */
export const paperLabel = node => (node.label ? labels[node.label] ?? null : null);

/**
 * The nodes placed in a paper, by page: [{ node, page, ref }] sorted by page. For the project's
 * paper the place comes from `label` (ref = "Theorem 3.4"), for the others from `sources`.
 */
export function nodesInPaper(paper) {
  const entries = [];
  for (const node of nodes) {
    if (paper.role === "own") {
      const place = paperLabel(node);
      if (place) entries.push({ node, page: place.page, ref: kindNumber(node.kind, place.number), number: place.number });
    } else {
      for (const source of node.sources) if (source.paper === paper.id) entries.push({ node, page: source.page ?? null, ref: source.ref ?? "" });
    }
  }
  const numeric = value => String(value ?? "").split(".").map(Number);
  return entries.sort((a, b) => (a.page ?? 1e9) - (b.page ?? 1e9)
    || numeric(a.number).reduce((d, x, i) => d || x - (numeric(b.number)[i] ?? 0), 0)
    || a.node.order - b.node.order);
}

/** How many nodes cite a paper. */
export const citationCount = paper => new Set(nodesInPaper(paper).map(entry => entry.node.id)).size;

/* ---------------------------------------------------------------- search */

/** Nodes matching every word of `query` in id, title or statement (both languages). */
export function searchNodes(query) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return nodes.filter(node => {
    const { title, statement } = node.raw;
    const hay = [node.id, title?.zh, title?.en, statement?.zh, statement?.en].join(" ").toLowerCase();
    return terms.every(term => hay.includes(term));
  });
}
