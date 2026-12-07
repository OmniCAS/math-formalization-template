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
