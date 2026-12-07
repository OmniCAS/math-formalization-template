// Turns a fresh copy of the template into a new project: replaces the demo (nodes, book, papers,
// paper, Lean sources) by a one-node skeleton under the project's own names.
//
// Usage: node scripts/init.mjs --slug <slug> --repo <owner/name> --library <LeanLibrary>
//                              --title-zh <标题> [--title-en <title>] [--port <n>]
//                              [--goal <node-id>] [--mathlib <rev> [--toolchain <toolchain>]]
//                              [--toolchain <toolchain>] [--force]
//
//   --goal       id of the placeholder main-theorem node (default main-theorem); site.yaml `goal`
//                and `mainline` point to it, its Lean name is <Library>.<id with _ for ->
//   --mathlib    require Mathlib at this git revision (lakefile.toml), `import Mathlib` in Defs.lean;
//                lean-toolchain becomes leanprover/lean4:<rev> when <rev> looks like v4.x.y,
//                otherwise --toolchain is required. lake-manifest.json is removed: make it with
//                `lake update` (or copy it from a project on the same Mathlib tag).
//   --toolchain  lean-toolchain, e.g. leanprover/lean4:v4.35.0 (or just v4.35.0)
//
// It refuses to run on a repository whose site.yaml no longer carries the template's slug, unless
// --force is given: everything under content/, paper/ and the Lean sources is overwritten.
// It writes .template.json (the template commit when the git history tells it, else null, and
// the template-owned files) for `npm run template:update`, and deletes itself.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import yaml from "js-yaml";

import { isGitRoot, ownedFiles, RECORD_FILE, repositoryFiles, TEMPLATE_SLUG, templateRecord } from "./lib/template-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const { values: args } = parseArgs({
  options: {
    slug: { type: "string" }, repo: { type: "string" }, library: { type: "string" },
    "title-zh": { type: "string" }, "title-en": { type: "string" },
    port: { type: "string", default: "10376" }, force: { type: "boolean", default: false },
    goal: { type: "string", default: "main-theorem" }, mathlib: { type: "string" }, toolchain: { type: "string" },
  },
});
const fail = (message) => { console.error(`init: ${message}`); process.exit(1); };
if (!args.slug || !args.repo || !args.library || !args["title-zh"]) {
  fail("usage: npm run init -- --slug <slug> --repo <owner/name> --library <LeanLibrary> --title-zh <标题> [--title-en <title>] [--port <n>] [--goal <node-id>] [--mathlib <rev>] [--toolchain <toolchain>]");
}
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(args.slug)) fail("--slug: lower-case letters, digits and hyphens");
if (!/^[\w.-]+\/[\w.-]+$/.test(args.repo)) fail("--repo: owner/name");
if (!/^[A-Z][A-Za-z0-9]*$/.test(args.library)) fail("--library: a Lean library name such as MyTheorem");
if (["Challenge", "Solution"].includes(args.library)) fail("--library: Challenge and Solution are taken");
if (!/^\d+$/.test(args.port)) fail("--port: a number");
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(args.goal)) fail("--goal: a node id (lower-case letters, digits and hyphens)");
if (args.mathlib != null && !/^[\w.\-\/]+$/.test(args.mathlib)) fail("--mathlib: a git revision (tag, branch or commit) of mathlib4");
const toolchainOf = value => (value.includes(":") ? value : `leanprover/lean4:${value}`);
let toolchain = args.toolchain ? toolchainOf(args.toolchain) : null;
if (args.mathlib != null && !toolchain) {
  if (/^v4\.\d+\.\d+(-rc\d+)?$/.test(args.mathlib)) toolchain = `leanprover/lean4:${args.mathlib}`;
  else fail(`--mathlib ${args.mathlib} is not a release tag such as v4.35.0: give the matching --toolchain (the lean-toolchain of that mathlib revision)`);
}
if (toolchain && !/^[\w.\-]+\/[\w.\-]+:[\w.\-]+$/.test(toolchain)) fail("--toolchain: such as leanprover/lean4:v4.35.0");

const file = (...parts) => path.join(root, ...parts);
const read = (...parts) => readFileSync(file(...parts), "utf8");
const write = (relative, content) => {
  mkdirSync(path.dirname(file(relative)), { recursive: true });
  writeFileSync(file(relative), content);
};
const remove = (relative) => rmSync(file(relative), { recursive: true, force: true });
/** The leading comment block of a YAML file (the field documentation), kept as it is. */
const header = (relative) => {
  const lines = read(relative).split("\n");
  const end = lines.findIndex(line => line.trim() !== "" && !line.startsWith("#"));
  return `${lines.slice(0, end).join("\n").trimEnd()}\n`;
};

const current = yaml.load(read("site.yaml"));
if (current.slug !== TEMPLATE_SLUG && !args.force) {
  fail(`site.yaml has slug "${current.slug}": this is not a fresh copy of the template. Pass --force to overwrite its content.`);
}
const oldLibrary = current.lean?.library ?? "Demo";
const lib = args.library;
const goal = args.goal;
const goalLean = `${lib}.${goal.replace(/-/g, "_")}`;
const titleZh = args["title-zh"], titleEn = args["title-en"] ?? titleZh;
const q = JSON.stringify; // a JSON string is a valid YAML scalar
const englishRequired = current.englishRequired ?? "all";

/* ---------------------------------------------------------------- the template version */

// The template commit this copy was made from, when the git history tells it: a clone of the
// template (a remote named …/math-formalization-template) whose template-owned files are unchanged.
// A repository made with GitHub's "Use this template" starts a new history: commit null.
function templateCommit() {
  if (!isGitRoot(root)) return null;
  const git = (...gitArgs) => spawnSync("git", ["-C", root, ...gitArgs], { encoding: "utf8" });
  const head = git("rev-parse", "HEAD");
  if (head.status !== 0) return null;
  const remotes = git("remote", "-v").stdout.split("\n").map(line => line.split(/\s+/)[1]).filter(Boolean);
  if (!remotes.some(url => /[/:]math-formalization-template(\.git)?\/?$/.test(url))) return null;
  const owned = ["src", "scripts", "lean/scripts", "index.html", "vite.config.js", ".claude/skills/formalization-site"];
  const clean = git("status", "--porcelain", "--", ...owned).stdout.trim() === "";
  return `${head.stdout.trim()}${clean ? "" : "-dirty"}`;
}
const commit = templateCommit();

/* ---------------------------------------------------------------- site and content */

write("site.yaml", `${header("site.yaml")}
slug: ${args.slug}
repository: ${args.repo}
branch: main
port: ${args.port}
languages: [zh, en]

title:
  zh: ${q(titleZh)}
  en: ${q(titleEn)}
tagline:
  zh: 形式化项目
  en: Formalization project

# 首页：主定理的节点 id。
goal: ${goal}

# 首页：这是什么，一段话。
about:
  zh: |-
    在这里用一段话说明：要形式化的是什么问题或哪篇文章，它为什么重要，证明走哪条路线。
  en: |-
    One paragraph: which problem or paper is being formalized, why it matters, and the route the proof takes.

# 首页：主线，从前置结论走到主定理的几步（节点 id，按顺序）。
mainline: [${goal}]

# 哪些正文页要有英文版（见文件开头）。
englishRequired: ${Array.isArray(englishRequired) ? `[${englishRequired.join(", ")}]` : englishRequired}

lean:
  dir: lean
  library: ${lib}
`);

write("content/nodes.yaml", `${header("content/nodes.yaml")}
schemaVersion: 1

nodes:
  - id: ${goal}
    kind: theorem
    title: { zh: 主定理, en: Main theorem }
    statement:
      zh: 在这里写主定理的陈述。公式写成 \\(a^2+b^2=c^2\\) 这样。
      en: State the main theorem here. Formulas are written like \\(a^2+b^2=c^2\\).
    deps: []
    lean: [${goalLean}]
`);

write("content/book.yaml", `${header("content/book.yaml")}
intro:
  page: intro
  title: { zh: 导言, en: Introduction }

parts:
  - id: main
    title: { zh: 主要结果, en: Main results }
    chapters:
      - id: main
        title: { zh: 主定理, en: The main theorem }
        sections: [${goal}]
`);

remove("content/book");
remove("content/en/book");
write("content/book/intro.md", "在这里写导言：要解决的问题是什么，它为什么重要，证明走哪条路线，这本书怎么读。\n");

write("content/papers.yaml", `${header("content/papers.yaml")}
papers: []
  # 被形式化的原文（许可证允许时把 PDF 放进一个目录，运行 npm run papers -- <目录>）：
  # - id: source-paper
  #   role: source
  #   cite: { zh: 原文, en: The paper }
  #   title: "…"
  #   authors: "…"
  #   venue: "…"
  #   year: 2026
  #   url: "https://arxiv.org/abs/…"
  #   file: arxiv-0000.00000.pdf
  #   sha256: …
  #
  # 本项目的论文（写出 paper/main.tex 并运行 npm run paper 之后）：
  # - id: site-paper
  #   role: own
  #   cite: { zh: 本项目论文, en: This project's paper }
  #   title: ${q(titleEn)}
  #   authors: ${q(args.repo)}
  #   venue: { zh: 由仓库中的 paper/main.tex 编译, en: Compiled from paper/main.tex in the repository }
  #   url: "https://github.com/${args.repo}/tree/main/paper"
  #   source: paper/main.pdf
  #   file: site-paper.pdf
  #   license: CC BY 4.0
  #   license_url: https://creativecommons.org/licenses/by/4.0/
`);

/* ---------------------------------------------------------------- paper */

// The preamble of the template's own paper (Unicode monospace for Lean, the \lean{…} macro, the
// note on \label), up to its theorem environments.
const templateTex = existsSync(file("paper/main.tex")) ? read("paper/main.tex") : "";
const preambleEnd = templateTex.indexOf("\\newtheorem{theorem}");
const preamble = templateTex.startsWith("\\documentclass") && preambleEnd > 0 ? templateTex.slice(0, preambleEnd) : `\\documentclass[11pt]{amsart}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage[colorlinks=true,linkcolor=blue,citecolor=blue,urlcolor=blue]{hyperref}
\\newcommand{\\lean}[1]{\\nolinkurl{#1}}

`;
remove("paper/build");
remove("paper/main.pdf");
write("paper/labels.json", `${JSON.stringify({ labels: {} }, null, 2)}\n`);
write("paper/main.tex", `${preamble}\\newtheorem{theorem}{Theorem}[section]
\\newtheorem{lemma}[theorem]{Lemma}
\\newtheorem{proposition}[theorem]{Proposition}
\\newtheorem{corollary}[theorem]{Corollary}
\\theoremstyle{definition}
\\newtheorem{definition}[theorem]{Definition}
\\newtheorem{example}[theorem]{Example}
\\theoremstyle{remark}
\\newtheorem{remark}[theorem]{Remark}

\\title{${titleEn.replace(/[\\{}%&#$_^~]/g, "")}}
\\author{${args.repo.replace(/[\\{}%&#$_^~]/g, "")}}
\\date{}

\\begin{document}

\\begin{abstract}
\\end{abstract}

\\maketitle

\\section{Introduction}

\\begin{theorem}\\label{thm:main}
State the main theorem here.
\\end{theorem}

In Lean, this is \\lean{${goalLean}} in \\lean{lean/Challenge/Main.lean}.

\\end{document}
`);

/* ---------------------------------------------------------------- Lean */

let lakefile = read("lean/lakefile.toml")
  .replace(new RegExp(`name = "${oldLibrary}"`, "g"), `name = "${lib}"`)
  .replace(new RegExp(`"${oldLibrary}"`, "g"), `"${lib}"`)
  .replace(new RegExp(`${oldLibrary}/Defs\\.lean`, "g"), `${lib}/Defs.lean`);
if (args.mathlib != null && !/^\s*name\s*=\s*"mathlib"/m.test(lakefile)) {
  const require = `[[require]]
name = "mathlib"
git = "https://github.com/leanprover-community/mathlib4.git"
rev = "${args.mathlib}"

`;
  // Before the first library (and its comment), as in a hand-written lakefile.
  const at = lakefile.search(/(^#[^\n]*\n)*^\[\[lean_lib\]\]/m);
  lakefile = at >= 0 ? `${lakefile.slice(0, at)}${require}${lakefile.slice(at)}` : `${lakefile.trimEnd()}\n\n${require}`;
}
write("lean/lakefile.toml", lakefile);
if (toolchain) write("lean/lean-toolchain", `${toolchain}\n`);
for (const entry of [`lean/${oldLibrary}`, `lean/${oldLibrary}.lean`, "lean/docs/formalization.json"]) remove(entry);
// The manifest is part of the source hash. Without new dependencies keep it, under the new name,
// so that the first `lake build` does not change it; with Mathlib it must be made by `lake update`.
if (args.mathlib != null) remove("lean/lake-manifest.json");
else if (existsSync(file("lean/lake-manifest.json"))) {
  const manifest = JSON.parse(read("lean/lake-manifest.json"));
  manifest.name = lib;
  write("lean/lake-manifest.json", `${JSON.stringify(manifest, null, 1)}\n`);
}
for (const dir of ["lean/Challenge", "lean/Solution", "lean/comparator"]) {
  for (const name of existsSync(file(dir)) ? readdirSync(file(dir)) : []) remove(path.join(dir, name));
}
const libraries = args.mathlib != null ? "Mathlib" : "the Lean core library";
write(`lean/${lib}.lean`, `import ${lib}.Defs\n`);
write(`lean/${lib}/Defs.lean`, `${args.mathlib != null ? "import Mathlib\n\n" : ""}/-
Trusted definitions.

Everything a statement in \`Challenge/\` refers to, and that is not already in ${libraries}, is
defined here. To know what has been proved, read this file and \`Challenge/\`.
-/

namespace ${lib}

end ${lib}
`);
write("lean/Challenge/Main.lean", `/-
Challenge file for \`comparator\` (https://github.com/leanprover/comparator): the statements to be
proved, with \`sorry\` as proof. \`Solution/Main.lean\` must prove the very same statements; then add
\`comparator/main.json\` and run \`scripts/comparator/run-all.sh\`.
-/
import ${lib}.Defs

namespace ${lib}

/-- **Main theorem.** Replace this placeholder by the real statement. -/
theorem ${goal.replace(/-/g, "_")} : True := by
  sorry

end ${lib}
`);
write("lean/Solution/.gitkeep", "");
write("lean/comparator/.gitkeep", "");

/* ---------------------------------------------------------------- package and README */

for (const name of ["package.json", "package-lock.json"]) {
  if (!existsSync(file(name))) continue;
  const data = JSON.parse(read(name));
  data.name = args.slug;
  if (data.packages?.[""]) data.packages[""].name = args.slug;
  if (name === "package.json") delete data.scripts.init;
  write(name, `${JSON.stringify(data, null, 2)}\n`);
}

write("README.md", `# ${titleZh}

${titleEn === titleZh ? "" : `${titleEn}\n\n`}形式化项目：Lean 工程在 \`lean/\`，论文在 \`paper/\`，网站从 \`content/\` 生成。仓库由 [math-formalization-template](https://github.com/OmniCAS/math-formalization-template) 生成，所用的模板版本记在 \`.template.json\`。

\`\`\`bash
npm install
\`\`\`

\`\`\`bash
npm run dev
\`\`\`

| 命令 | 作用 |
| --- | --- |
| \`npm run check\` | 检查数据、链接、公式、Lean 导出是否过期，并跑单元测试 |
| \`npm run build\` | 检查后生成静态站 \`dist/\` |
| \`npm run lean:status\` | 从 Lean 源码与 comparator 结果导出 \`lean/docs/formalization.json\` |
| \`npm run lean:library\` | 生成核对节点表 \`library:\` 名字的 Lean 文件（在 Lean 机器上运行） |
| \`npm run lean:overrides -- <包目录>\` | 让 Lake 使用已构建好的共享包（在另一台机器上构建时） |
| \`npm run paper\` | 编译 \`paper/main.tex\`，生成 \`paper/labels.json\` |
| \`npm run papers -- <目录>\` | 把外来 PDF 复制到 \`public/papers/\` 并核对校验和 |
| \`npm run template:update -- <模板目录>\` | 把新版模板拉进来（\`--dry-run\` 只看会改什么） |

怎么推进、各阶段改哪些文件：[\`.claude/skills/formalization-site/SKILL.md\`](.claude/skills/formalization-site/SKILL.md)。
`);

/* ---------------------------------------------------------------- export, record, next steps */

execFileSync(process.execPath, [file("scripts/lean-status.mjs")], { cwd: root, stdio: "inherit" });
rmSync(file("scripts/init.mjs"));
write(RECORD_FILE, templateRecord(commit, ownedFiles(repositoryFiles(root), { withInit: false })));

console.log(`
init: ${args.slug} is ready (Lean library ${lib}, goal ${goal}, ${args.mathlib != null ? `Mathlib ${args.mathlib}, ` : ""}port ${args.port}).
  ${RECORD_FILE}: template commit ${commit ?? "unknown (null)"}
Next:
  1. lean/lake-manifest.json must exist before the first build. ${args.mathlib != null
    ? `init removed the template's (it has no Mathlib):
     make it once with \`cd lean && lake update\` on a machine that may fetch, or copy it from a
     project on the same Mathlib tag and set its "name" to "${lib}"; commit it.`
    : `The template's (no dependencies) is kept, renamed.
     When you add Mathlib, make it again once with \`cd lean && lake update\` on a machine that may
     fetch, or copy it from a project on the same Mathlib tag and set its "name" to "${lib}".`}
  2. Build: \`cd lean && lake build\`. Lean builds may run on another machine (a build server with a
     shared, already-built Mathlib: \`npm run lean:overrides -- <packages dir>\`); see
     .claude/skills/formalization-site/references/lean-workflow.md.
  3. npm run check && npm run dev
  4. Write the nodes in content/nodes.yaml (see the skill).
`);
