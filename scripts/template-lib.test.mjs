import assert from "node:assert/strict";
import test from "node:test";

import { isOwned, mergePackageJson, ownedFiles, planUpdate, siteSlug, templateRecord } from "./lib/template-lib.mjs";

test("owned paths", () => {
  for (const file of ["src/main.js", "scripts/lib/x.mjs", "lean/scripts/comparator/run.sh", "index.html", "vite.config.js", ".claude/skills/formalization-site/SKILL.md"]) assert.ok(isOwned(file), file);
  for (const file of ["site.yaml", "content/nodes.yaml", "paper/main.tex", "public/x.pdf", "lean/Demo/Defs.lean", "lean/comparator/g.json", "README.md", "AGENTS.md", ".gitignore", "package.json", ".claude/skills/other/SKILL.md", "srcx/a.js", "index.html.bak", "src/../site.yaml", "scripts/../../x"]) assert.ok(!isOwned(file), file);
  assert.deepEqual(ownedFiles(["src/b.js", "src/a.js", "site.yaml", "scripts/init.mjs", "src/.DS_Store", "scripts/__pycache__/x.pyc"]), ["scripts/init.mjs", "src/a.js", "src/b.js"]);
  assert.deepEqual(ownedFiles(["scripts/init.mjs", "scripts/check.mjs"], { withInit: false }), ["scripts/check.mjs"]);
});

test("plan: add, change, keep, and remove only what the previous record listed", () => {
  const project = new Map([["src/a.js", "old"], ["src/b.js", "same"], ["src/gone.js", "x"], ["scripts/mine.mjs", "project's own"], ["content/x.md", "y"]]);
  const template = new Map([["src/a.js", "new"], ["src/b.js", "same"], ["src/c.js", "added"]]);
  const io = { exists: file => project.has(file), same: file => project.get(file) === template.get(file) };
  const plan = planUpdate({ templateFiles: [...template.keys()], previous: ["src/a.js", "src/b.js", "src/gone.js", "src/never-there.js", "content/x.md"], ...io });
  assert.deepEqual(plan.add, ["src/c.js"]);
  assert.deepEqual(plan.change, ["src/a.js"]);
  assert.deepEqual(plan.unchanged, ["src/b.js"]);
  assert.deepEqual(plan.remove, ["src/gone.js"], "not the project's own file, not a missing one, never outside the owned paths");
  assert.deepEqual(plan.files, ["src/a.js", "src/b.js", "src/c.js"]);
  assert.deepEqual(planUpdate({ templateFiles: [...template.keys()], previous: null, ...io }).remove, [], "no previous record: nothing is removed");
});

test("package.json: scripts and dependencies merged, the rest stays", () => {
  const project = {
    name: "my-theorem", private: true, type: "module", version: "1.0.0",
    scripts: { dev: "vite", check: "old check", mine: "node mine.mjs" },
    dependencies: { katex: "^0.16.0", extra: "^1.0.0" },
    devDependencies: { vite: "^5.4.0" },
  };
  const template = {
    name: "math-formalization-template", private: true, type: "module",
    scripts: { dev: "vite", check: "new check", "lean:library": "node scripts/library-check.mjs", init: "node scripts/init.mjs" },
    dependencies: { katex: "^0.16.11" },
    devDependencies: { vite: "^5.4.0" },
  };
  const { result, changes, dependenciesChanged } = mergePackageJson(project, template, { dropScripts: ["init"] });
  assert.equal(result.name, "my-theorem");
  assert.equal(result.version, "1.0.0");
  assert.deepEqual(result.scripts, { dev: "vite", check: "new check", mine: "node mine.mjs", "lean:library": "node scripts/library-check.mjs" });
  assert.deepEqual(Object.keys(result.scripts), ["dev", "check", "mine", "lean:library"], "project order, new keys appended");
  assert.deepEqual(result.dependencies, { katex: "^0.16.11", extra: "^1.0.0" });
  assert.deepEqual(changes, { scripts: ["check", "lean:library"], dependencies: ["katex"] });
  assert.equal(dependenciesChanged, true);
  assert.equal(mergePackageJson(project, { scripts: { dev: "vite" } }).dependenciesChanged, false);
  assert.equal(mergePackageJson({ name: "p" }, template).result.scripts.init, "node scripts/init.mjs", "a fresh copy keeps init");
});

test(".template.json and the slug", () => {
  assert.equal(templateRecord("abc", ["src/b.js", "src/a.js"]), `{\n  "repository": "OmniCAS/math-formalization-template",\n  "commit": "abc",\n  "files": [\n    "src/a.js",\n    "src/b.js"\n  ]\n}\n`);
  assert.equal(JSON.parse(templateRecord(null, [])).commit, null);
  assert.equal(siteSlug("# c\nslug: my-theorem\nrepository: x\n"), "my-theorem");
  assert.equal(siteSlug("slug: \"quoted\"   # comment\n"), "quoted");
  assert.equal(siteSlug("title: x\n"), null);
});
