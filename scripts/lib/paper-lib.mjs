// Reading the labels of the project's paper out of the LaTeX aux file (scripts/build-paper.mjs).

/** Splits `{a}{b{c}}{d}` into its top-level brace groups: ["a", "b{c}", "d"]. */
export function braceGroups(text) {
  const groups = [];
  let depth = 0, start = -1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\\") { i++; continue; }
    if (char === "{") { if (depth++ === 0) start = i + 1; }
    else if (char === "}") { if (--depth === 0) groups.push(text.slice(start, i)); }
    else if (depth === 0 && !/\s/.test(char)) break;
  }
  return groups;
}

/**
 * The document labels of an aux file: { label: { page, number, anchor? } }. Keeps the labels
 * written by \label in the text: the hyperref form {number}{page}{title}{anchor}{} and the plain
 * form {number}{page}; skips the rest (e.g. `tocindent*` labels of amsart, whose value is a length).
 */
export function parseAuxLabels(aux) {
  const labels = {};
  for (const line of aux.split("\n")) {
    const match = /^\\newlabel\{([^{}]+)\}(.*)$/.exec(line.trim());
    if (!match) continue;
    const [outer] = braceGroups(match[2]);
    if (outer == null) continue;
    const inner = braceGroups(outer);
    if (inner.length !== 5 && inner.length !== 2) continue;
    const page = Number(inner[1]);
    if (!Number.isInteger(page) || page < 1) continue;
    const entry = { page, number: inner[0] };
    if (inner.length === 5 && inner[3]) entry.anchor = inner[3];
    labels[match[1]] = entry;
  }
  return labels;
}
