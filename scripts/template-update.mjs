// Pulls a newer version of the template into a project made from it.
//
// Usage, at the root of the project:
//   npm run template:update -- <path to a template checkout> [--dry-run] [--allow-dirty]
// For a project that does not have this script yet, run the template's copy:
//   node <template>/scripts/template-update.mjs <template> [--dry-run] [--allow-dirty]
//
// Template-owned paths (src/, scripts/, lean/scripts/, index.html, vite.config.js,
// .claude/skills/formalization-site/) are copied over the project's. Never touched: site.yaml,
// content/, paper/, public/, the Lean sources and comparator configurations and results, README.md,
// AGENTS.md, .gitignore. package.json: scripts, dependencies and devDependencies are merged (the
// template wins for its keys, the project's extra keys stay). .template.json records the template
// commit and the files copied; a file of the previous record that the template no longer has is
// deleted. scripts/init.mjs is copied only into a project that still has the template's slug.
//
//   --dry-run      print what would change, write nothing
//   --allow-dirty  accept a template checkout with uncommitted changes (commit gets "-dirty")
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { isGitRoot, mergePackageJson, ownedFiles, planUpdate, RECORD_FILE, repositoryFiles, siteSlug, TEMPLATE_SLUG, templateRecord } from "./lib/template-lib.mjs";

const fail = message => { console.error(`template:update: ${message}`); process.exit(1); };
const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: { "dry-run": { type: "boolean", default: false }, "allow-dirty": { type: "boolean", default: false } },
});
if (positionals.length !== 1) fail("usage: npm run template:update -- <path to a template checkout> [--dry-run] [--allow-dirty]");

const project = process.cwd();
const template = path.resolve(positionals[0]);
const dry = args["dry-run"];
if (!existsSync(path.join(project, "package.json")) || !existsSync(path.join(project, "site.yaml"))) fail(`run it at the root of a project (no package.json and site.yaml in ${project})`);
if (!existsSync(path.join(template, "site.yaml")) || !existsSync(path.join(template, "scripts/lib/template-lib.mjs"))) fail(`${template} is not a checkout of the template`);
if (realpathSync(project) === realpathSync(template)) fail("this is the template itself; run it in a project made from the template");
if (siteSlug(readFileSync(path.join(template, "site.yaml"), "utf8")) !== TEMPLATE_SLUG) fail(`${template}: site.yaml does not carry the template's slug ${TEMPLATE_SLUG}`);

/* ---------------------------------------------------------------- the template version */

const git = (...gitArgs) => spawnSync("git", ["-C", template, ...gitArgs], { encoding: "utf8" });
if (!isGitRoot(template)) fail(`${template} is not a git checkout (its own repository)`);
const head = git("rev-parse", "HEAD");
if (head.status !== 0) fail(`${template} has no commit`);
const dirty = git("status", "--porcelain").stdout.trim() !== "";
if (dirty && !args["allow-dirty"]) fail(`${template} has uncommitted changes; commit them or pass --allow-dirty`);
const commit = `${head.stdout.trim()}${dirty ? "-dirty" : ""}`;

/* ---------------------------------------------------------------- the plan */

const projectSlug = siteSlug(readFileSync(path.join(project, "site.yaml"), "utf8"));
const withInit = projectSlug === TEMPLATE_SLUG;
const templateFiles = ownedFiles(repositoryFiles(template), { withInit });
const recordPath = path.join(project, RECORD_FILE);
const previousRecord = existsSync(recordPath) ? JSON.parse(readFileSync(recordPath, "utf8")) : null;
const mode = file => statSync(file).mode & 0o777;
const plan = planUpdate({
  templateFiles,
  previous: previousRecord?.files ?? null,
  exists: file => existsSync(path.join(project, file)),
  same: file => {
    const mine = path.join(project, file), theirs = path.join(template, file);
    return readFileSync(mine).equals(readFileSync(theirs)) && mode(mine) === mode(theirs);
  },
});

const readJson = file => JSON.parse(readFileSync(file, "utf8"));
const pkg = mergePackageJson(readJson(path.join(project, "package.json")), readJson(path.join(template, "package.json")), { dropScripts: withInit ? [] : ["init"] });
const pkgText = `${JSON.stringify(pkg.result, null, 2)}\n`;
const pkgChanged = pkgText !== readFileSync(path.join(project, "package.json"), "utf8");
const record = templateRecord(commit, plan.files);
const recordChanged = !existsSync(recordPath) || readFileSync(recordPath, "utf8") !== record;

/* ---------------------------------------------------------------- report and write */

const list = (label, files) => { if (files.length) console.log(`  ${label} (${files.length}):\n${files.map(file => `    ${file}`).join("\n")}`); };
console.log(`template:update${dry ? " (dry run, nothing written)" : ""}: template ${commit} → ${path.relative(process.cwd(), project) || "."}`);
list("added", plan.add);
list("updated", plan.change);
list("removed", plan.remove);
console.log(`  unchanged: ${plan.unchanged.length} file(s)`);
if (pkgChanged) {
  for (const [section, keys] of Object.entries(pkg.changes)) console.log(`  package.json ${section}: ${keys.join(", ")}`);
} else console.log("  package.json: unchanged");
if (pkg.dependenciesChanged) console.log("  dependencies changed: run npm install");
console.log(`  ${RECORD_FILE}: ${recordChanged ? (previousRecord ? "updated" : "created") : "unchanged"}`);

// Lines of the template's .gitignore that the project's lacks (the project's file is not touched).
const ignoreLines = file => (existsSync(file) ? readFileSync(file, "utf8").split("\n").map(line => line.trim()).filter(line => line && !line.startsWith("#")) : []);
const projectIgnores = new Set(ignoreLines(path.join(project, ".gitignore")));
const missingIgnores = ignoreLines(path.join(template, ".gitignore")).filter(line => !projectIgnores.has(line));
if (missingIgnores.length) console.log(`  note: the template's .gitignore has lines this project's lacks (not changed): ${missingIgnores.join(", ")}`);

if (!dry) {
  for (const file of [...plan.add, ...plan.change]) {
    const from = path.join(template, file), to = path.join(project, file);
    mkdirSync(path.dirname(to), { recursive: true });
    copyFileSync(from, to);
    chmodSync(to, mode(from));
  }
  for (const file of plan.remove) rmSync(path.join(project, file), { force: true });
  if (pkgChanged) writeFileSync(path.join(project, "package.json"), pkgText);
  if (recordChanged) writeFileSync(recordPath, record);
}

console.log(`
Next:${pkg.dependenciesChanged ? "\n  npm install            (dependencies changed)" : ""}
  npm run lean:status    (the export format may have changed)
  npm run check`);
