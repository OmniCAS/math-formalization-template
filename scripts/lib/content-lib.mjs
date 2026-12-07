// Pure functions behind scripts/check-content.mjs (npm run check), kept apart so that they can be
// unit-tested (scripts/content-lib.test.mjs).

const FORMULA = /\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g;

/**
 * The node ids of the `[[id]]` and `[[id|text]]` links of a text, in order. Links are resolved
 * outside formulas only, as in src/markdown.js: `k[[t]]` inside `\( \)` is a formula, not a link.
 */
export function nodeLinkIds(text) {
  const prose = String(text ?? "").replace(FORMULA, " ");
  return [...prose.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map(match => match[1].trim());
}

/**
 * Which body pages must have an English version, from `englishRequired` in site.yaml:
 *   all (default)  every page
 *   mainline       the goal, the nodes of `mainline`, and the prose pages (pages that are not nodes)
 *   none           no page
 *   [names]        the listed node ids and page names
 * `pages`: the page names to consider; `nodeIds`: the ids of the node table; `known`: every name a
 * list entry may use (node ids and page names). Returns { required: Set, problems: [message] }.
 */
export function englishRequiredPages(setting, { pages, nodeIds, goal, mainline = [], known = new Set() }) {
  const all = [...pages];
  if (setting == null || setting === "all") return { required: new Set(all), problems: [] };
  if (setting === "none") return { required: new Set(), problems: [] };
  if (setting === "mainline") {
    const main = new Set([goal, ...mainline]);
    return { required: new Set(all.filter(name => main.has(name) || !nodeIds.has(name))), problems: [] };
  }
  if (Array.isArray(setting)) {
    const problems = setting.filter(name => typeof name !== "string" || !(nodeIds.has(name) || known.has(name)))
      .map(name => `englishRequired: ${JSON.stringify(name)} is neither a node nor a page`);
    const listed = new Set(setting);
    return { required: new Set(all.filter(name => listed.has(name))), problems };
  }
  return { required: new Set(all), problems: [`englishRequired: ${JSON.stringify(setting)} is not all, mainline, none or a list of node ids and page names`] };
}

/**
 * Problems of a prose section `{ page, title }` of content/book.yaml, given the names of the page
 * files that exist (zh or en): [{ level: "error"|"warning", message }]. A page whose file is not
 * written yet is only a warning: the site shows it with the "not written yet" notice.
 */
export function pageSectionProblems(entry, files) {
  if (!entry?.page) return [{ level: "error", message: "a section is a node id or { page, title }" }];
  const problems = [];
  if (!files.has(entry.page)) problems.push({ level: "warning", message: `page ${entry.page} has no file content/book/${entry.page}.md yet (the page shows "not written yet")` });
  if (!entry.title?.zh) problems.push({ level: "error", message: `page ${entry.page} has no title.zh` });
  return problems;
}

/**
 * What is wrong with an in-site link `#/…`, or null. `pages`: the prose pages (files and the
 * `{ page }` entries of book.yaml, written or not).
 */
export function routeProblem(href, { chapterIds, nodeIds, pages, paperIds }) {
  const [pathPart, query = ""] = href.slice(2).split("?");
  const [name = "", arg, extra] = pathPart.split("/").filter(Boolean);
  if (extra) return "unknown route";
  const params = new URLSearchParams(query);
  switch (name) {
    case "": return arg ? "unknown route" : null;
    case "book": return arg && !chapterIds.has(arg) ? `no chapter ${arg}` : null;
    case "n": return nodeIds.has(arg) ? null : `no node ${arg}`;
    case "p": return pages.has(arg) ? null : `no page ${arg}`;
    case "dag": return params.get("n") && !nodeIds.has(params.get("n")) ? `no node ${params.get("n")}` : arg ? "unknown route" : null;
    case "papers": case "lean": return arg ? "unknown route" : null;
    case "paper": return paperIds.has(arg) ? null : `no paper ${arg}`;
    default: return "unknown route";
  }
}
