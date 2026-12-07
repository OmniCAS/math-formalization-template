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
