// Turns a fresh copy of the template into a new project: replaces the demo (nodes, book, papers,
// paper, Lean sources) by a one-node skeleton under the project's own names.
//
// Usage: node scripts/init.mjs --slug <slug> --repo <owner/name> --library <LeanLibrary>
//                              --title-zh <标题> [--title-en <title>] [--port <n>] [--force]
//
// It refuses to run on a repository whose site.yaml no longer carries the template's slug, unless
// --force is given: everything under content/, paper/ and the Lean sources is overwritten.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import yaml from "js-yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE_SLUG = "math-formalization-template";

const { values: args } = parseArgs({
  options: {
    slug: { type: "string" }, repo: { type: "string" }, library: { type: "string" },
    "title-zh": { type: "string" }, "title-en": { type: "string" },
    port: { type: "string", default: "10376" }, force: { type: "boolean", default: false },
  },
});
const fail = (message) => { console.error(`init: ${message}`); process.exit(1); };
if (!args.slug || !args.repo || !args.library || !args["title-zh"]) {
  fail("usage: node scripts/init.mjs --slug <slug> --repo <owner/name> --library <LeanLibrary> --title-zh <标题> [--title-en <title>] [--port <n>]");
}
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(args.slug)) fail("--slug: lower-case letters, digits and hyphens");
if (!/^[\w.-]+\/[\w.-]+$/.test(args.repo)) fail("--repo: owner/name");
if (!/^[A-Z][A-Za-z0-9]*$/.test(args.library)) fail("--library: a Lean library name such as MyTheorem");
if (["Challenge", "Solution"].includes(args.library)) fail("--library: Challenge and Solution are taken");
if (!/^\d+$/.test(args.port)) fail("--port: a number");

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
const titleZh = args["title-zh"], titleEn = args["title-en"] ?? titleZh;
const q = JSON.stringify; // a JSON string is a valid YAML scalar

/* ---------------------------------------------------------------- site and content */

write("site.yaml", `# 站点配置。字段说明见 .claude/skills/formalization-site/references/data-model.md。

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
goal: main-theorem

# 首页：这是什么，一段话。
about:
  zh: |-
    在这里用一段话说明：要形式化的是什么问题或哪篇文章，证明的主要想法，现在做到哪一步。
  en: |-
    One paragraph: which problem or paper is being formalized, the main idea of the proof, and where the work stands.

# 首页：主线，从前置结论走到主定理的几步（节点 id，按顺序）。
mainline: [main-theorem]

lean:
  dir: lean
  library: ${lib}
`);

write("content/nodes.yaml", `${header("content/nodes.yaml")}
schemaVersion: 1

nodes:
  - id: main-theorem
    kind: theorem
    title: { zh: 主定理, en: Main theorem }
    statement:
      zh: 在这里写主定理的陈述。公式写成 \\(a^2+b^2=c^2\\) 这样。
      en: State the main theorem here. Formulas are written like \\(a^2+b^2=c^2\\).
    deps: []
    lean: [${lib}.main_theorem]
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
        sections: [main-theorem]
`);

remove("content/book");
remove("content/en/book");
write("content/book/intro.md", "在这里写导言：问题是什么，这本书怎么读，现在做到哪一步。\n");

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

remove("paper/build");
remove("paper/main.pdf");
write("paper/labels.json", `${JSON.stringify({ labels: {} }, null, 2)}\n`);
write("paper/main.tex", `\\documentclass[11pt]{amsart}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage[colorlinks=true,linkcolor=blue,citecolor=blue,urlcolor=blue]{hyperref}

% Every statement carries a \\label. Write the same name in the \`label\` field of the node in
% content/nodes.yaml; \`npm run paper\` reads the page of each label from the aux file.

\\newtheorem{theorem}{Theorem}[section]
\\newtheorem{lemma}[theorem]{Lemma}
\\newtheorem{proposition}[theorem]{Proposition}
\\newtheorem{corollary}[theorem]{Corollary}
\\theoremstyle{definition}
\\newtheorem{definition}[theorem]{Definition}
\\newtheorem{example}[theorem]{Example}
\\theoremstyle{remark}
\\newtheorem{remark}[theorem]{Remark}

\\title{${titleEn.replace(/[\\{}%&#$_^~]/g, "")}}
\\author{}
\\date{}

\\begin{document}

\\begin{abstract}
\\end{abstract}

\\maketitle

\\section{Introduction}

\\begin{theorem}\\label{thm:main}
State the main theorem here.
\\end{theorem}

\\end{document}
`);

/* ---------------------------------------------------------------- Lean */

const lakefile = read("lean/lakefile.toml");
write("lean/lakefile.toml", lakefile
  .replace(new RegExp(`name = "${oldLibrary}"`, "g"), `name = "${lib}"`)
  .replace(new RegExp(`"${oldLibrary}"`, "g"), `"${lib}"`)
  .replace(new RegExp(`${oldLibrary}/Defs\\.lean`, "g"), `${lib}/Defs.lean`));
for (const entry of [`lean/${oldLibrary}`, `lean/${oldLibrary}.lean`, "lean/docs/formalization.json"]) remove(entry);
// The manifest is part of the source hash: keep it, under the new name, so that the first
// `lake build` does not change it.
if (existsSync(file("lean/lake-manifest.json"))) {
  const manifest = JSON.parse(read("lean/lake-manifest.json"));
  manifest.name = lib;
  write("lean/lake-manifest.json", `${JSON.stringify(manifest, null, 1)}\n`);
}
for (const dir of ["lean/Challenge", "lean/Solution", "lean/comparator"]) {
  for (const name of existsSync(file(dir)) ? readdirSync(file(dir)) : []) remove(path.join(dir, name));
}
write(`lean/${lib}.lean`, `import ${lib}.Defs\n`);
write(`lean/${lib}/Defs.lean`, `/-
Trusted definitions.

Everything a statement in \`Challenge/\` refers to, and that is not already in the libraries the
project depends on, is defined here. To know what has been proved, read this file and \`Challenge/\`.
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
theorem main_theorem : True := by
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

${titleEn === titleZh ? "" : `${titleEn}\n\n`}形式化项目：Lean 工程在 \`lean/\`，论文在 \`paper/\`，网站从 \`content/\` 生成。仓库由 [math-formalization-template](https://github.com/OmniCAS/math-formalization-template) 生成。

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
| \`npm run paper\` | 编译 \`paper/main.tex\`，生成 \`paper/labels.json\` |
| \`npm run papers -- <目录>\` | 把外来 PDF 复制到 \`public/papers/\` 并核对校验和 |

怎么推进、各阶段改哪些文件：[\`.claude/skills/formalization-site/SKILL.md\`](.claude/skills/formalization-site/SKILL.md)。
`);

/* ---------------------------------------------------------------- export and next steps */

execFileSync(process.execPath, [file("scripts/lean-status.mjs")], { cwd: root, stdio: "inherit" });
rmSync(file("scripts/init.mjs"));

console.log(`
init: ${args.slug} is ready (Lean library ${lib}, port ${args.port}).
Next:
  1. cd lean && lake build        (add Mathlib to lakefile.toml first if the project needs it)
  2. npm run check && npm run dev
  3. write the nodes in content/nodes.yaml (see .claude/skills/formalization-site/SKILL.md)
`);
