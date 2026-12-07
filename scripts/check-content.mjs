// Checks the content of the site: the node table, the book, the papers, links, formulas, the
// English coverage (which pages must have an English version: `englishRequired` in site.yaml).
// Errors exit 1; warnings are printed. Ends with a one-screen summary.
// Usage: node scripts/check-content.mjs   (part of `npm run check`)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import yaml from "js-yaml";
import katex from "katex";

import { findCycle } from "../src/graph-model.js";
import { englishRequiredPages, nodeLinkIds } from "./lib/content-lib.mjs";
import { exportFromDisk, STATUSES } from "./lib/lean-status-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = file => readFileSync(path.join(root, file), "utf8");
const load = file => yaml.load(read(file)) ?? {};
const errors = [], warnings = [];
const error = message => errors.push(message);
const warn = message => warnings.push(message);

const KINDS = new Set(["definition", "lemma", "proposition", "theorem", "corollary", "conjecture", "example", "remark"]);
const ROLES = new Set(["own", "source", "reference"]);
const site = load("site.yaml");
const nodes = load("content/nodes.yaml").nodes ?? [];
const book = load("content/book.yaml");
const papers = load("content/papers.yaml").papers ?? [];
const pagesIn = dir => (existsSync(path.join(root, dir)) ? readdirSync(path.join(root, dir)).filter(name => name.endsWith(".md")).map(name => name.slice(0, -3)) : []);
const zhPages = new Set(pagesIn("content/book")), enPages = new Set(pagesIn("content/en/book"));
const labelsFile = path.join(root, "paper/labels.json");
const labels = existsSync(labelsFile) ? JSON.parse(readFileSync(labelsFile, "utf8")).labels ?? {} : null;

/* ---------------------------------------------------------------- nodes */
const ids = new Set();
for (const [index, node] of nodes.entries()) {
  const where = `nodes.yaml: ${node.id ?? `#${index + 1}`}`;
  if (typeof node.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(node.id)) error(`${where}: invalid id`);
  else if (ids.has(node.id)) error(`${where}: duplicate id`);
  ids.add(node.id);
  if (!KINDS.has(node.kind)) error(`${where}: unknown kind ${JSON.stringify(node.kind)}`);
  if (!node.title?.zh) error(`${where}: missing title.zh`);
  if (!node.statement?.zh) error(`${where}: missing statement.zh`);
  if (!Array.isArray(node.deps)) error(`${where}: deps must be a list`);
}
for (const node of nodes) {
  for (const dep of node.deps ?? []) if (!ids.has(dep)) error(`nodes.yaml: ${node.id}: unknown dependency ${dep}`);
  for (const source of node.sources ?? []) if (!papers.some(paper => paper.id === source.paper)) error(`nodes.yaml: ${node.id}: sources: unknown paper ${source.paper}`);
  if (node.label && labels && !labels[node.label]) error(`nodes.yaml: ${node.id}: label ${node.label} is not in paper/labels.json`);
}
const cycle = findCycle(new Map(nodes.map(node => [node.id, node.deps ?? []])));
if (cycle) error(`nodes.yaml: dependency cycle ${cycle.join(" → ")}`);
if (!ids.has(site.goal)) error(`site.yaml: goal ${site.goal} is not a node`);
for (const id of site.mainline ?? []) if (!ids.has(id)) error(`site.yaml: mainline: unknown node ${id}`);

/* ---------------------------------------------------------------- book */
const placed = new Set(), chapterIds = new Set(), bookPages = new Set();
const pageSection = (entry, where) => {
  if (!entry.page) { error(`${where}: a section is a node id or { page, title }`); return; }
  bookPages.add(entry.page);
  if (!zhPages.has(entry.page) && !enPages.has(entry.page)) error(`${where}: page file content/book/${entry.page}.md is missing`);
  if (!entry.title?.zh) error(`${where}: page ${entry.page} has no title.zh`);
};
if (book.intro) pageSection(book.intro, "book.yaml: intro");
for (const part of book.parts ?? []) {
  for (const chapter of part.chapters ?? []) {
    if (chapterIds.has(chapter.id)) error(`book.yaml: duplicate chapter id ${chapter.id}`);
    chapterIds.add(chapter.id);
    for (const entry of chapter.sections ?? []) {
      const where = `book.yaml: ${chapter.id}`;
      if (typeof entry === "string") {
        if (!ids.has(entry)) error(`${where}: unknown node ${entry}`);
        else if (placed.has(entry)) error(`${where}: node ${entry} is listed twice`);
        placed.add(entry);
      } else pageSection(entry, where);
    }
  }
}

/* ---------------------------------------------------------------- papers */
const paperIds = new Set();
for (const paper of papers) {
  if (paperIds.has(paper.id)) error(`papers.yaml: duplicate id ${paper.id}`);
  paperIds.add(paper.id);
  if (!ROLES.has(paper.role)) error(`papers.yaml: ${paper.id}: unknown role ${paper.role}`);
  if (paper.role === "own" && (!paper.source || !existsSync(path.join(root, paper.source)))) error(`papers.yaml: ${paper.id}: own paper source ${paper.source} is missing (run \`npm run paper\`)`);
}

/* ---------------------------------------------------------------- texts: formulas and links */
let formulas = 0;
function checkText(where, value) {
  if (value == null) return;
  const source = String(value).replace(/```[\s\S]*?```|`[^`\n]*`/g, " ");
  for (const match of source.matchAll(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g)) {
    formulas++;
    try { katex.renderToString(match[1] ?? match[2], { throwOnError: true, strict: "ignore" }); }
    catch (e) { error(`${where}: formula does not render: ${(match[1] ?? match[2]).trim().slice(0, 60)} (${String(e.message).split("\n")[0].slice(0, 80)})`); }
  }
  // Node links are resolved outside formulas only (as in src/markdown.js): k[[t]] is not a link.
  for (const id of nodeLinkIds(source)) if (!ids.has(id)) error(`${where}: [[${id}]] is not a node`);
  for (const match of source.matchAll(/\]\((#\/[^)\s]*)\)/g)) {
    const problem = routeProblem(match[1]);
    if (problem) error(`${where}: link ${match[1]}: ${problem}`);
  }
}
function routeProblem(href) {
  const [pathPart, query = ""] = href.slice(2).split("?");
  const [name = "", arg, extra] = pathPart.split("/").filter(Boolean);
  if (extra) return "unknown route";
  const params = new URLSearchParams(query);
  switch (name) {
    case "": return arg ? "unknown route" : null;
    case "book": return arg && !chapterIds.has(arg) ? `no chapter ${arg}` : null;
    case "n": return ids.has(arg) ? null : `no node ${arg}`;
    case "p": return zhPages.has(arg) || enPages.has(arg) ? null : `no page ${arg}`;
    case "dag": return params.get("n") && !ids.has(params.get("n")) ? `no node ${params.get("n")}` : arg ? "unknown route" : null;
    case "papers": case "lean": return arg ? "unknown route" : null;
    case "paper": return paperIds.has(arg) ? null : `no paper ${arg}`;
    default: return "unknown route";
  }
}
const both = (where, value) => { if (value && typeof value === "object") { checkText(`${where}.zh`, value.zh); checkText(`${where}.en`, value.en); } else checkText(where, value); };
for (const node of nodes) for (const key of ["title", "statement", "note"]) both(`nodes.yaml: ${node.id}.${key}`, node[key]);
for (const key of ["title", "tagline", "about"]) both(`site.yaml: ${key}`, site[key]);
for (const part of book.parts ?? []) {
  both(`book.yaml: ${part.id}.title`, part.title);
  for (const chapter of part.chapters ?? []) { both(`book.yaml: ${chapter.id}.title`, chapter.title); both(`book.yaml: ${chapter.id}.intro`, chapter.intro); }
}
for (const name of zhPages) checkText(`content/book/${name}.md`, read(`content/book/${name}.md`));
for (const name of enPages) checkText(`content/en/book/${name}.md`, read(`content/en/book/${name}.md`));

/* ---------------------------------------------------------------- warnings */
const english = englishRequiredPages(site.englishRequired, {
  pages: zhPages, nodeIds: ids, goal: site.goal, mainline: site.mainline ?? [], known: new Set([...zhPages, ...enPages, ...bookPages]),
});
for (const problem of english.problems) error(`site.yaml: ${problem}`);
const unplaced = nodes.filter(node => !placed.has(node.id)).map(node => node.id);
if (unplaced.length) warn(`nodes not placed in the book (${unplaced.length}): ${unplaced.join(", ")}`);
const noBody = nodes.filter(node => !zhPages.has(node.id) && !enPages.has(node.id)).map(node => node.id);
if (noBody.length) warn(`nodes without a body page (${noBody.length}): ${noBody.join(", ")}`);
for (const name of [...zhPages, ...enPages]) if (!ids.has(name) && !bookPages.has(name)) warn(`content/book: ${name}.md is neither a node nor a page of book.yaml`);
const missingEn = {
  titles: [...nodes.filter(node => !node.title?.en).map(node => node.id), ...(book.parts ?? []).flatMap(part => [part, ...(part.chapters ?? [])]).filter(entry => !entry.title?.en).map(entry => entry.id)],
  statements: nodes.filter(node => !node.statement?.en).map(node => node.id),
  pages: [...zhPages].filter(name => english.required.has(name) && !enPages.has(name)),
};
const scope = site.englishRequired == null || site.englishRequired === "all" ? "" : ` (englishRequired: ${Array.isArray(site.englishRequired) ? "list" : site.englishRequired})`;
for (const [what, list] of Object.entries(missingEn)) if (list.length) warn(`missing English ${what} (${list.length})${what === "pages" ? scope : ""}: ${list.join(", ")}`);

const leanDir = path.join(root, site.lean?.dir ?? "lean");
const status = exportFromDisk({ dir: leanDir, nodes, library: site.lean?.library ?? null });
const notFound = Object.entries(status.declarations).filter(([, d]) => !d.occurrences.length).map(([name]) => name);
if (notFound.length) warn(`Lean names not found in the sources (${notFound.length}): ${notFound.join(", ")}`);

/* ---------------------------------------------------------------- report */
for (const message of warnings) console.log(`warning: ${message}`);
for (const message of errors) console.error(`error: ${message}`);
const sectionPages = [...placed, ...bookPages];
const written = sectionPages.filter(name => zhPages.has(name) || enPages.has(name)).length;
const enWritten = sectionPages.filter(name => enPages.has(name)).length;
console.log(`
check-content: ${nodes.length} nodes, ${chapterIds.size} chapters, ${papers.length} papers, ${formulas} formulas
  status   ${STATUSES.map(s => `${s} ${status.counts[s]}`).join(" · ")}
  pages    ${written} / ${sectionPages.length} sections of the book written
  English  titles ${nodes.length - nodes.filter(node => !node.title?.en).length}/${nodes.length} · statements ${nodes.length - missingEn.statements.length}/${nodes.length} · pages ${enWritten}/${written}
  ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
