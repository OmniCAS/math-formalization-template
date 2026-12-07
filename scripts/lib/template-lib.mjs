// What a project made from the template takes from it: the template-owned paths, the record of
// the template version a project was last updated from (.template.json), and the pure parts of
// `npm run template:update` (scripts/template-update.mjs) and of `npm run init`. No dependencies.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";

export const TEMPLATE_REPOSITORY = "OmniCAS/math-formalization-template";
export const TEMPLATE_SLUG = "math-formalization-template";
export const RECORD_FILE = ".template.json";
/** Paths the template owns: copied over the project's by template:update. A trailing / is a directory. */
export const OWNED_PATHS = ["src/", "scripts/", "lean/scripts/", "index.html", "vite.config.js", ".claude/skills/formalization-site/"];
/** package.json keys merged from the template (its value wins for a key it has). */
export const PACKAGE_SECTIONS = ["scripts", "dependencies", "devDependencies"];
const JUNK = new Set([".DS_Store", "__pycache__", "node_modules"]);

/** A relative path inside an owned path. Paths with a `..` segment are never owned: .template.json is read back from disk. */
export const isOwned = file => !file.split("/").includes("..") && OWNED_PATHS.some(prefix => (prefix.endsWith("/") ? file.startsWith(prefix) : file === prefix));
const isJunk = file => file.split("/").some(part => JUNK.has(part));

/**
 * The template-owned files of a list of repository paths, sorted. `withInit`: keep
 * scripts/init.mjs (only for a project that still carries the template's slug: init deletes
 * itself after use).
 */
export function ownedFiles(files, { withInit = true } = {}) {
  return [...new Set(files)].filter(file => isOwned(file) && !isJunk(file) && (withInit || file !== "scripts/init.mjs")).sort();
}

/** Whether `dir` is the top level of a git working tree (not a folder inside another repository). */
export function isGitRoot(dir) {
  const run = spawnSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { encoding: "utf8" });
  return run.status === 0 && realpathSync(run.stdout.trim()) === realpathSync(dir);
}

/**
 * The files of a directory that git would commit (tracked and untracked, not ignored) that exist
 * on disk; without git, every file found by walking the owned paths.
 */
export function repositoryFiles(dir) {
  const run = isGitRoot(dir) ? spawnSync("git", ["-C", dir, "ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }) : { status: 1 };
  if (run.status === 0) return run.stdout.split("\0").filter(file => file && existsSync(path.join(dir, file)));
  const found = [];
  const walk = rel => {
    const full = path.join(dir, rel);
    if (!existsSync(full)) return;
    for (const entry of readdirSync(full, { withFileTypes: true })) {
      if (JUNK.has(entry.name)) continue;
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else found.push(child);
    }
  };
  for (const prefix of OWNED_PATHS) {
    if (prefix.endsWith("/")) walk(prefix.slice(0, -1));
    else if (existsSync(path.join(dir, prefix))) found.push(prefix);
  }
  return found;
}

/** The content of .template.json. `commit`: the template commit (sha, sha-dirty) or null. */
export function templateRecord(commit, files) {
  return `${JSON.stringify({ repository: TEMPLATE_REPOSITORY, commit: commit ?? null, files: [...files].sort() }, null, 2)}\n`;
}

/**
 * What template:update does to the files:
 *   templateFiles  the owned files of the template checkout (to be copied)
 *   previous       the `files` of the project's .template.json, or null when there is none
 *   exists(file)   whether the project has the file
 *   same(file)     whether the project's file equals the template's (bytes and mode)
 * Returns { add, change, unchanged, remove, files }: a file of `previous` that the template no
 * longer has is removed when the project still has it (only owned paths); with no previous record
 * nothing is removed; files the template never owned are not looked at.
 */
export function planUpdate({ templateFiles, previous, exists, same }) {
  const files = [...new Set(templateFiles)].sort();
  const plan = { add: [], change: [], unchanged: [], remove: [], files };
  for (const file of files) {
    if (!exists(file)) plan.add.push(file);
    else if (same(file)) plan.unchanged.push(file);
    else plan.change.push(file);
  }
  if (Array.isArray(previous)) {
    const kept = new Set(files);
    plan.remove = [...new Set(previous)].filter(file => typeof file === "string" && isOwned(file) && !kept.has(file) && exists(file)).sort();
  }
  return plan;
}

/**
 * package.json after the update: `scripts`, `dependencies` and `devDependencies` are merged (the
 * template's value wins for a key it has, the project's extra keys stay, in the project's order
 * with new keys appended); `name` and every other key stay the project's. `dropScripts`: template
 * scripts not to bring in (init, for a project that has been initialised).
 * Returns { result, changes: { section: [keys added or changed] }, dependenciesChanged }.
 */
export function mergePackageJson(project, template, { dropScripts = [] } = {}) {
  const result = { ...project };
  const changes = {};
  for (const section of PACKAGE_SECTIONS) {
    const mine = project[section] ?? {}, theirs = template[section] ?? {};
    const merged = { ...mine };
    for (const [key, value] of Object.entries(theirs)) {
      if (section === "scripts" && dropScripts.includes(key)) continue;
      merged[key] = value;
    }
    const changed = Object.keys(merged).filter(key => mine[key] !== merged[key]);
    if (changed.length) changes[section] = changed;
    if (Object.keys(merged).length || section in project) result[section] = merged;
  }
  return { result, changes, dependenciesChanged: Boolean(changes.dependencies || changes.devDependencies) };
}

/** The slug of a site.yaml text (a plain `slug:` line), or null. */
export function siteSlug(siteYaml) {
  const match = /^slug:\s*["']?([^"'\s#]+)/m.exec(siteYaml ?? "");
  return match ? match[1] : null;
}
