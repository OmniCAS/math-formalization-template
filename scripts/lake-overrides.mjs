// Points Lake at an already-built shared package set, so that a build on another machine (a build
// server with Mathlib built once for many projects) performs no git operation and builds nothing
// but this project.
//
// Usage, at the root of the project:
//   npm run lean:overrides -- <packages dir> [--out <file>]
//
// Reads <lean dir>/lake-manifest.json and writes <lean dir>/.lake/package-overrides.json, which
// maps every package of the manifest to <packages dir>/<name> as a `path` package:
//   { "schemaVersion": "1.1.0", "packages": [ { "type": "path", "name", "dir", "inherited",
//     "manifestFile", "configFile", "scope" }, … ] }
// Each directory must exist. Where it has a .git/HEAD readable as plain text, a checked-out
// revision that differs from the manifest's `rev` is reported as a warning (for a snapshot
// repository, "snapshot of <repo>@<rev>", the revision it was taken from). The script never runs
// git and writes nothing but that one file (or the file given by --out). It needs no Node
// packages, so it runs on a machine where only `node` is installed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const fail = message => { console.error(`lean:overrides: ${message}`); process.exit(1); };
const { values: args, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: "string" } } });
if (positionals.length !== 1) fail("usage: npm run lean:overrides -- <packages dir> [--out <file>]");

const root = process.cwd();
const packagesDir = path.resolve(positionals[0]);
if (!existsSync(packagesDir)) fail(`no directory ${packagesDir}`);

// lean.dir of site.yaml (default lean), read without a YAML parser.
const siteFile = path.join(root, "site.yaml");
const leanDirName = existsSync(siteFile) ? /^lean:\s*\n(?:[ \t]+.*\n)*?[ \t]+dir:\s*["']?([^"'\s#]+)/m.exec(readFileSync(siteFile, "utf8"))?.[1] ?? "lean" : "lean";
const leanDir = path.join(root, leanDirName);
const manifestFile = path.join(leanDir, "lake-manifest.json");
if (!existsSync(manifestFile)) fail(`${path.relative(root, manifestFile)} is missing: make it once with \`lake update\` on a machine that may fetch, or copy it from a project on the same Mathlib tag (and set its "name")`);
const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
const packages = manifest.packages ?? [];
if (!packages.length) fail(`${path.relative(root, manifestFile)} lists no package: nothing to override`);

/**
 * The upstream revision checked out in `dir`, read from .git as plain text, or null. A shared
 * package set may hold snapshot repositories (one commit "snapshot of <owner>/<repo>@<rev>"):
 * then the revision named in the last line of .git/logs/HEAD counts. Otherwise .git/HEAD and its
 * ref (loose or in packed-refs).
 */
function checkedOut(dir) {
  const git = path.join(dir, ".git");
  try {
    const log = path.join(git, "logs", "HEAD");
    if (existsSync(log)) {
      const snapshot = /snapshot of \S+@([0-9a-f]{40})\s*$/.exec(readFileSync(log, "utf8").trimEnd().split("\n").at(-1));
      if (snapshot) return snapshot[1];
    }
    const head = readFileSync(path.join(git, "HEAD"), "utf8").trim();
    if (/^[0-9a-f]{40}$/.test(head)) return head;
    const ref = /^ref:\s*(\S+)$/.exec(head)?.[1];
    if (!ref) return null;
    const loose = path.join(git, ref);
    if (existsSync(loose)) return readFileSync(loose, "utf8").trim();
    const packed = path.join(git, "packed-refs");
    if (!existsSync(packed)) return null;
    const line = readFileSync(packed, "utf8").split("\n").find(entry => entry.endsWith(` ${ref}`));
    return line ? line.split(" ")[0] : null;
  } catch {
    return null; // no .git, or .git is a file (worktree): nothing to compare
  }
}

const missing = [], warnings = [];
const overrides = packages.map(entry => {
  const dir = path.join(packagesDir, entry.name);
  if (!existsSync(dir)) missing.push(dir);
  else if (entry.rev) {
    const rev = checkedOut(dir);
    if (rev && rev !== entry.rev) warnings.push(`${entry.name}: ${dir} has ${rev.slice(0, 12)} checked out, the manifest wants ${entry.rev.slice(0, 12)}`);
  }
  return {
    type: "path",
    name: entry.name,
    dir,
    inherited: entry.inherited ?? false,
    manifestFile: entry.manifestFile ?? "lake-manifest.json",
    configFile: entry.configFile ?? "lakefile.lean",
    scope: entry.scope ?? "",
  };
});
if (missing.length) fail(`missing package directories:\n  ${missing.join("\n  ")}`);
for (const warning of warnings) console.warn(`warning: ${warning}`);

const out = args.out ? path.resolve(args.out) : path.join(leanDir, ".lake", "package-overrides.json");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ schemaVersion: "1.1.0", packages: overrides }, null, 1));
console.log(`lean:overrides: wrote ${path.relative(root, out) || out} (${overrides.length} packages from ${packagesDir}).`);
