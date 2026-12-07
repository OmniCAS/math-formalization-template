// Pure functions behind `npm run lean:status` (scripts/lean-status.mjs) and
// `lean/scripts/comparator/run-all.sh` (scripts/record-comparator.mjs): reading Lean declarations
// out of the sources, the checksum of the sources, and the derivation of the seven statuses.
// The rules are those of .claude/skills/formalization-site/references/data-model.md.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const STATUSES = ["certified", "proved", "defined", "stated", "planned", "library", "informal"];
/** Strength of a formalization status: planned < stated < defined = proved < certified. */
const RANK = { planned: 0, stated: 1, defined: 2, proved: 2, certified: 3 };
const DEFINITION_KEYWORDS = new Set(["def", "structure", "inductive", "abbrev", "class", "instance", "opaque", "class inductive"]);
const THEOREM_KEYWORDS = new Set(["theorem", "lemma", "axiom"]);
const MODIFIERS = "(?:(?:private|protected|noncomputable|partial|unsafe|nonrec|scoped|local)\\s+)*";
const DECL = new RegExp(`^\\s*((?:@\\[[^\\]]*\\]\\s*)*)${MODIFIERS}(theorem|lemma|def|abbrev|structure|class\\s+inductive|class|inductive|instance|axiom|opaque)\\s+([^\\s:({\\[]+)`);
const SCOPE = /^\s*(?:noncomputable\s+)?(namespace|section|end)\b\s*([^\s-]*)/;

/**
 * The source with comments (line `--`, nested block `/- -/`, docstrings) replaced by spaces and
 * string literals kept: same length and same line breaks, so line numbers survive.
 */
export function stripComments(source) {
  const out = source.split("");
  let i = 0, depth = 0;
  const blank = (from, to) => { for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " "; };
  while (i < source.length) {
    if (depth > 0) {
      if (source.startsWith("/-", i)) { depth++; blank(i, i + 2); i += 2; continue; }
      if (source.startsWith("-/", i)) { depth--; blank(i, i + 2); i += 2; continue; }
      blank(i, i + 1); i++; continue;
    }
    if (source.startsWith("/-", i)) { depth = 1; blank(i, i + 2); i += 2; continue; }
    if (source.startsWith("--", i)) { const end = source.indexOf("\n", i); const stop = end < 0 ? source.length : end; blank(i, stop); i = stop; continue; }
    if (source[i] === '"') {
      i++;
      while (i < source.length && source[i] !== '"' && source[i] !== "\n") i += source[i] === "\\" ? 2 : 1;
      i++; continue;
    }
    if (source[i] === "'" && source[i + 2] === "'") { i += 3; continue; } // a character literal such as '-'
    i++;
  }
  return out.join("");
}

/** The `/-- … -/` docstring right above line `index` (attribute lines skipped), or "". */
function docstringAbove(lines, index) {
  let cursor = index - 1;
  while (cursor >= 0 && /^\s*@\[[^\]]*\]\s*$/.test(lines[cursor])) cursor--;
  if (cursor < 0 || !lines[cursor].trimEnd().endsWith("-/")) return "";
  const end = cursor;
  while (cursor >= 0 && !lines[cursor].includes("/--")) cursor--;
  if (cursor < 0) return "";
  return lines.slice(cursor, end + 1).join("\n").trim().replace(/^\/--\s*/, "").replace(/\s*-\/$/, "").replace(/^ {2,}/gm, "");
}

/**
 * Every named declaration of one file: { name (full, with namespaces), keyword, line, statement,
 * doc, sorry }. `statement` runs from the keyword to `:=` (comments removed; structures,
 * inductives and classes: their whole block); `sorry` is whether the body contains `sorry`.
 */
export function parseDeclarations(source) {
  const lines = source.split("\n");
  const code = stripComments(source).split("\n");
  const scopes = [];
  const found = [];
  let open = null;
  const close = () => { if (open) { found.push(finish(open)); open = null; } };
  const finish = decl => {
    const body = code.slice(decl.index, decl.end).join("\n");
    const head = body.slice(body.search(/\b(theorem|lemma|def|abbrev|structure|class|inductive|instance|axiom|opaque)\b/));
    const block = /^(structure|inductive|class)/.test(decl.keyword);
    const cut = block ? head.length : (head.indexOf(":=") >= 0 ? head.indexOf(":=") : head.search(/\n\s*\||\swhere\b/) >= 0 ? head.search(/\n\s*\||\swhere\b/) : head.length);
    const statement = head.slice(0, cut).split("\n").map(line => line.trimEnd()).join("\n").trim();
    return {
      name: decl.name, keyword: decl.keyword, line: decl.index + 1, statement,
      doc: docstringAbove(lines, decl.index), sorry: /\b(sorry|admit)\b/.test(body),
    };
  };
  for (let index = 0; index < code.length; index++) {
    const text = code[index];
    const scope = SCOPE.exec(text);
    if (scope) {
      close();
      if (scope[1] === "end") scopes.pop();
      else scopes.push({ kind: scope[1], name: scope[1] === "namespace" ? scope[2] : "" });
      continue;
    }
    const match = DECL.exec(text);
    if (match) {
      close();
      const raw = match[3];
      const prefix = scopes.filter(s => s.kind === "namespace" && s.name).map(s => s.name).join(".");
      const name = raw.startsWith("_root_.") ? raw.slice(7) : prefix ? `${prefix}.${raw}` : raw;
      open = { name, keyword: match[2].replace(/\s+/g, " "), index, end: code.length };
      continue;
    }
    // A new top-level command ends the body of the open declaration.
    if (open && /^(@\[|open\b|variable\b|universe\b|set_option\b|attribute\b|#|example\b|mutual\b)/.test(text)) {
      open.end = index;
      close();
    }
    if (open) open.end = index + 1;
  }
  close();
  return found;
}

/** Lines that contain `sorry` (or `admit`) outside comments: [{ line }]. */
export function sorryLines(source) {
  return stripComments(source).split("\n").flatMap((text, index) => (/\b(sorry|admit)\b/.test(text) ? [{ line: index + 1 }] : []));
}

/** The `.lean` files of a Lean project (relative paths, sorted), without `.lake` and `.tools`. */
export function leanFiles(dir) {
  const result = [];
  const walk = rel => {
    for (const entry of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(child);
      else if (entry.name.endsWith(".lean")) result.push(child);
    }
  };
  walk("");
  return result.sort();
}

/** The comparator configurations `comparator/*.json` (without results.json), sorted. */
export function comparatorConfigs(dir) {
  const folder = path.join(dir, "comparator");
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter(name => name.endsWith(".json") && name !== "results.json").sort().map(name => ({
    id: name.replace(/\.json$/, ""),
    file: `comparator/${name}`,
    config: JSON.parse(readFileSync(path.join(folder, name), "utf8")),
  }));
}

/**
 * SHA-256 of the sources: every `.lean` file, the lakefile, `lean-toolchain`,
 * `lake-manifest.json` and the comparator configurations, by sorted path; each file contributes
 * its path and its bytes.
 */
export function sourcesHash(dir) {
  const extra = ["lakefile.toml", "lakefile.lean", "lean-toolchain", "lake-manifest.json"].filter(name => existsSync(path.join(dir, name)));
  const files = [...leanFiles(dir), ...extra, ...comparatorConfigs(dir).map(c => c.file)].sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(`${file}\n`);
    hash.update(readFileSync(path.join(dir, file)));
    hash.update("\n");
  }
  return hash.digest("hex");
}

/**
 * Status of one declaration from its occurrences [{ file, keyword, sorry }]:
 *   none → planned;
 *   a definition keyword (def, structure, inductive, abbrev, class, instance, opaque) → defined
 *   when one occurrence is written out without `sorry`, otherwise stated (definitions are the
 *   trusted part: never proved, never certified);
 *   an occurrence outside Challenge/ without `sorry` → proved, and certified when `certified`
 *   (listed in a passing, fresh comparator configuration); otherwise (all `sorry`, or `axiom`) →
 *   stated.
 */
export function declarationStatus(occurrences, { certified = false } = {}) {
  if (!occurrences.length) return "planned";
  if (occurrences.some(o => DEFINITION_KEYWORDS.has(o.keyword))) {
    return occurrences.some(o => DEFINITION_KEYWORDS.has(o.keyword) && !o.sorry) ? "defined" : "stated";
  }
  const proved = occurrences.some(o => o.keyword !== "axiom" && !o.sorry && !o.file.startsWith("Challenge/"));
  if (!proved) return "stated";
  return certified ? "certified" : "proved";
}

/**
 * Status of a node of content/nodes.yaml. `declarations`: name → { keyword, status } for the
 * names found in the sources (a name absent from it is planned).
 */
export function nodeStatus(node, declarations) {
  if (node.formalize === false) return "informal";
  const names = node.lean ?? [];
  if (!names.length) return node.library?.length ? "library" : "planned";
  const entries = names.map(name => declarations[name] ?? { keyword: null, status: "planned" });
  // Theorem-like declarations decide (a missing one counts as planned); otherwise all of them.
  const theorems = entries.filter(entry => entry.keyword == null || THEOREM_KEYWORDS.has(entry.keyword));
  const pool = theorems.length ? theorems : entries;
  return pool.reduce((weakest, entry) => (RANK[entry.status] < RANK[weakest] ? entry.status : weakest), "certified");
}

/**
 * The whole export (lean/docs/formalization.json) from what has been read:
 *   nodes      content/nodes.yaml `nodes`
 *   files      [{ file, source }] the .lean files
 *   configs    comparatorConfigs(dir)
 *   results    lean/comparator/results.json or null
 *   hash, toolchain, library
 */
export function buildExport({ nodes, files, configs, results, hash, toolchain, library }) {
  const fresh = Boolean(results && results.sourcesHash === hash);
  const occurrences = new Map();
  const sorries = [];
  for (const { file, source } of files) {
    for (const decl of parseDeclarations(source)) {
      if (!occurrences.has(decl.name)) occurrences.set(decl.name, []);
      occurrences.get(decl.name).push({ ...decl, file });
    }
    for (const { line } of sorryLines(source)) sorries.push({ file, line });
  }
  const configOf = new Map();
  for (const { id, config } of configs) for (const name of config.theorem_names ?? []) if (!configOf.has(name)) configOf.set(name, id);
  const passing = name => configs.some(({ id, config }) => (config.theorem_names ?? []).includes(name) && results?.configs?.[id]?.ok === true);

  const wanted = new Set([...nodes.flatMap(node => (node.formalize === false ? [] : node.lean ?? [])), ...configOf.keys()]);
  const declarations = {};
  for (const name of [...wanted].sort()) {
    const found = occurrences.get(name) ?? [];
    const main = found.find(o => o.file.startsWith("Challenge/")) ?? found[0];
    declarations[name] = {
      keyword: main?.keyword ?? null,
      status: declarationStatus(found, { certified: fresh && passing(name) }),
      config: configOf.get(name) ?? null,
      statement: main?.statement ?? null,
      doc: main?.doc || (found.find(o => o.doc)?.doc ?? ""),
      occurrences: found.map(o => ({ file: o.file, line: o.line, sorry: o.sorry })),
    };
  }
  const nodeStatuses = {};
  const counts = Object.fromEntries(STATUSES.map(status => [status, 0]));
  for (const node of nodes) {
    const status = nodeStatus(node, declarations);
    nodeStatuses[node.id] = { status };
    counts[status]++;
  }
  return {
    schemaVersion: 2,
    toolchain,
    library,
    sourcesHash: hash,
    comparator: {
      fresh,
      checkedAt: results?.checkedAt ?? null,
      sandbox: results?.sandbox ?? null,
      configs: configs.map(({ id, file, config }) => ({
        id, file,
        challenge: config.challenge_module ?? null,
        solution: config.solution_module ?? null,
        theorems: config.theorem_names ?? [],
        ok: results?.configs?.[id]?.ok ?? null,
      })),
    },
    declarations,
    nodes: nodeStatuses,
    sorries,
    counts,
  };
}

/** Reads the Lean project in `dir` and returns the export (see buildExport). */
export function exportFromDisk({ dir, nodes, library }) {
  const files = leanFiles(dir).map(file => ({ file, source: readFileSync(path.join(dir, file), "utf8") }));
  const resultsPath = path.join(dir, "comparator", "results.json");
  const toolchainPath = path.join(dir, "lean-toolchain");
  return buildExport({
    nodes,
    files,
    configs: comparatorConfigs(dir),
    results: existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, "utf8")) : null,
    hash: sourcesHash(dir),
    toolchain: existsSync(toolchainPath) ? readFileSync(toolchainPath, "utf8").trim() : null,
    library,
  });
}
