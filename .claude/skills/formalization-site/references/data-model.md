# 数据模型

站点的全部内容来自下面几个文件。手写的只有前五项；后三项由脚本生成，提交进仓库。

| 文件 | 内容 | 谁写 |
| --- | --- | --- |
| `site.yaml` | 站名、仓库、主定理、首页的一段话、主线 | 手写 |
| `content/nodes.yaml` | 节点表：每条定义、引理、定理一行 | 手写 |
| `content/book.yaml` | 书的目录：部分、章、节 | 手写 |
| `content/book/<id>.md` | 每一节的正文（英文在 `content/en/book/`） | 手写 |
| `content/papers.yaml` | 文献：本项目的论文、被形式化的原文、参考文献 | 手写 |
| `paper/labels.json` | 本项目论文里每个 `\label` 的页码 | `npm run paper` |
| `lean/docs/formalization.json` | 每个 Lean 声明与每个节点的状态 | `npm run lean:status` |
| `.template.json` | 代码来自模板的哪个提交 | `npm run init`、`npm run template:update` |

## 站点（`site.yaml`）

| 字段 | 含义 |
| --- | --- |
| `slug` | 站点的短名，小写字母、数字、连字符。 |
| `repository`、`branch` | GitHub 仓库（`owner/name`）与分支。Lean 源码和论文的直链由它们生成。 |
| `port` | 本地预览的端口。 |
| `languages` | 语言列表，第一个是默认语言。 |
| `title`、`tagline` | `{ zh, en }`，站名与副标题。 |
| `goal` | 主定理的节点 id。它的陈述显示在首页最上面。 |
| `about` | `{ zh, en }`，首页的一段话：问题是什么，为什么值得做，证明走哪条路。不写进展。 |
| `mainline` | 主线：从前置结论走到主定理的几步，节点 id 按顺序排。 |
| `englishRequired` | `npm run check` 对哪些页面提示“缺英文正文”：`all`（缺省，全部页面）、`mainline`（主定理、主线上的节点、导言和其他散文页）、`none`，或一个由节点 id 与散文页名组成的列表。标题与陈述的英文不受它影响，缺了总会提示。 |
| `lean.dir`、`lean.library` | Lean 工程的目录与库名。 |

`goal` 和 `mainline` 里的 id 必须是节点表里已有的节点。

## 节点（`content/nodes.yaml`）

一个节点是一条数学陈述。它有一个稳定的 `id`，四个视图都用这个 id 找到它：书里的一节（`#/n/<id>`）、依赖图上的一个点、论文里的一个 `\label`、Lean 里的一个或几个声明。

| 字段 | 必填 | 含义 |
| --- | --- | --- |
| `id` | 是 | 小写字母、数字、连字符。定下后不改，链接都靠它。 |
| `kind` | 是 | `definition`、`lemma`、`proposition`、`theorem`、`corollary`、`conjecture`、`example`、`remark` 之一。 |
| `title` | 是 | `{ zh, en }`。 |
| `statement` | 是 | `{ zh, en }`，一段话，公式写 `\( \)` 与 `\[ \]`。书页顶部、右栏卡片、依赖图面板显示的都是它，所以陈述只写这一处。 |
| `deps` | 是 | 直接依赖的节点 id（可为空）。依赖图的边。不允许成环。 |
| `label` | 否 | 本项目论文 `paper/main.tex` 里对应的 `\label`。有它，节点卡上就有“论文第 p 页”的链接，阅读器翻到该页时右栏列出这个节点。它必须出现在 `paper/labels.json` 里，所以先 `npm run paper`，再写 `label`。 |
| `sources` | 否 | 文献出处的列表，每项 `{ paper, ref, page }`：`paper` 是 `content/papers.yaml` 的 id，`ref` 是原文编号（如 `Theorem 1`；出处是题库或另一个 Lean 仓库时写题号或声明全名），`page` 是 PDF 的实际页码，可缺。原文托管在站内且写了 `page` 时，出处可点开到阅读器的那一页。 |
| `lean` | 否 | 本仓库 `lean/` 里的声明全名（带命名空间），第一个是主声明。可以先写名字后写代码：找不到的声明算“未开始”。 |
| `library` | 否 | 直接使用的库中声明，每项 `{ name, module }`。节点没有 `lean` 而有 `library` 时，状态是“库中已有”。`npm run lean:status` 不检查这些名字是否存在；用 `npm run lean:library` 在能跑 Lean 的机器上核对名字与模块。 |
| `formalize` | 否 | 写 `false` 表示不打算形式化（例子、说明、超出范围的内容）。 |
| `note` | 否 | `{ zh, en }`，对状态的补充说明，例如“只证了 \(m\ne n\) 的情形”。显示在状态旁边。 |

### 状态

状态不手写，由 `npm run lean:status` 推导，共七种：

| 状态 | 显示 | 什么时候 |
| --- | --- | --- |
| `informal` | 不形式化 | 节点写了 `formalize: false`。 |
| `library` | 库中已有 | 没有 `lean`，有 `library`。 |
| `planned` | 未开始 | 没有 `lean` 也没有 `library`；或 `lean` 里的声明在源码里还找不到。 |
| `stated` | 已陈述 | 声明已在源码里，但每一处的证明都是 `sorry`（通常只在 `Challenge/` 里）。`axiom` 也算这一档。 |
| `defined` | 已定义 | 定义类声明（`def`、`structure`、`inductive`、`abbrev`、`class`、`instance`、`opaque`）已经写出来，不含 `sorry`；含 `sorry` 的定义算“已陈述”。定义不会成为“已证明”或“已认证”：它是可信部分，comparator 不检查，要靠人读。 |
| `proved` | 已证明 | 定理类声明（`theorem`、`lemma`）在 `Challenge/` 之外有一处不含 `sorry` 的证明。 |
| `certified` | 已认证 | 已证明，声明名列在某个 `lean/comparator/<配置>.json` 的 `theorem_names` 里，`lean/comparator/results.json` 记录该配置通过，并且记录时的源码校验和与当前一致。 |

一个节点列了几个声明时，节点的状态取其中定理类声明（`theorem`、`lemma`、`axiom`）里最弱的一个，次序是 `planned < stated < proved < certified`；没有定理类声明时取全部声明里最弱的，次序是 `planned < stated < defined`。所以只列了定义的节点，全部写出来之后是“已定义”。

三点要记住：

- “已证明”只是源码的文本检查（声明体里没有 `sorry`），它依赖的引理可能还有 `sorry`。可靠的结论只有“已认证”。全工程的 `sorry` 清单在 Lean 页上。
- 只在库文件里、没有写进 `Challenge/` 的定理最多到“已证明”。
- 源码一改，校验和就变，所有“已认证”退回“已证明”，直到重新运行 comparator。这样站上的“已认证”永远指当前这份源码。

进度条只统计定理一侧的节点，即状态是 `planned`、`stated`、`proved`、`certified` 的节点；“已定义”的节点在进度条旁边单独报一个数，`informal` 与 `library` 不计。

## 目录（`content/book.yaml`）

```yaml
intro: { page: intro, title: { zh: 导言, en: Introduction } }
parts:
  - id: preliminaries
    title: { zh: 预备知识, en: Preliminaries }
    chapters:
      - id: divisibility
        title: { zh: 整除与素数, en: Divisibility and primes }
        intro: { zh: 章首的一段话, en: … }      # 可缺
        sections: [dvd, prime, { page: route, title: { zh: …, en: … } }]
```

- `intro` 是导言，正文在 `content/book/<page>.md`。点“正文”（`#/book`）进来看到的就是这一页，目录在左栏。没有 `intro` 时 `#/book` 只有一页目录，`npm run check` 给出警告。
- 一节是节点 id，或 `{ page, title }`（不对应节点的散文页，正文在 `content/book/<page>.md`）。散文页的文件还没写时，`npm run check` 给出提示，页面显示“本节正文尚未撰写”。
- 章连续编号（1、2、3……，不随部分重置），节编号是“章.节”。
- 每个节点至多出现一次。没编入目录的节点仍有页面，`npm run check` 会列出它们。
- 前置知识放在第一部分。读者从这里读起，所以库中已有的概念也要有节点和一节正文。

## 正文（`content/book/<id>.md`）

Markdown，公式写 `\( \)` 与 `\[ \]`，`[[id]]` 链接到另一个节点（显示它的标题），`[文字](#/…)` 链接到站内任何页面。节点页的顶部已经自动显示陈述，正文不要再抄一遍，从二级标题写起。建议的骨架：

```markdown
## 直观理解
## 证明
## 例子
## 在整个证明里的作用
## 形式化里怎么写
## 出处
```

不必每节都有全部六段。正文里不写作者与原文编号，出处只放在最后一段。正文文件不存在时，页面照常显示陈述、依赖、Lean 与出处，并注明“本节正文尚未撰写”。

英文正文放 `content/en/book/<id>.md`，缺的显示中文。

## 文献（`content/papers.yaml`）

| 字段 | 含义 |
| --- | --- |
| `id` | 节点的 `sources` 用它引用。 |
| `role` | `own`（本项目的论文）、`source`（被形式化的原文）、`reference`（参考文献）。文献页按这三组排列。 |
| `cite` | `{ zh, en }`，卡片与出处里显示的简称。 |
| `title`、`authors`、`venue`、`year`、`url` | 书目信息。`venue` 可以是字符串或 `{ zh, en }`。 |
| `file` | 站内托管的 PDF 文件名，位于 `public/papers/`（不进 Git）。`null` 表示只列书目：许可证不允许转载的文章、题库、别的 Lean 仓库都这样登记，给 `url`。 |
| `sha256` | 外来 PDF 的校验和。`npm run papers -- <目录>` 从该目录复制并核对。 |
| `source` | 仅 `own`：仓库里 PDF 的路径（`paper/main.pdf`），构建与预览开始时复制为 `public/papers/<file>`。 |
| `license`、`license_url` | 托管 PDF 的许可证。外来 PDF 只在许可证允许时托管，否则只给链接。 |

## 本项目的论文（`paper/`）

`paper/main.tex` 是汇总整个证明的论文。给每条陈述加 `\label`，在节点表里把同一个名字写进 `label`。`npm run paper` 做三件事：编译（默认用 `tectonic`，可用环境变量 `TEX_ENGINE` 换成 `latexmk`），把 PDF 放到 `paper/main.pdf`，从 aux 读出每个 `\label` 的页码与编号写进 `paper/labels.json`：

```json
{ "labels": { "thm:fta": { "page": 1, "number": "1.1", "anchor": "theorem.1.1" } } }
```

`paper/main.pdf` 与 `paper/labels.json` 都提交进仓库，所以构建网站不需要 TeX。论文骨架里有一个 `\lean{…}` 命令，用来排 Lean 的名字和文件路径：等宽，长名字可以在点和下划线处断行，下划线直接写，不用转义（`\lean{MyTheorem.main_theorem}`）。骨架的导言区还配好了能显示 Lean 里常见 Unicode 符号的等宽字体。

## Lean 工程（`lean/`）

各类文件怎么写、在另一台机器上怎么构建，见 [Lean 工程](lean-workflow.md)。这里只列格式。

```text
lean/
  lakefile.toml  lean-toolchain  lake-manifest.json
  <库名>/Defs.lean        可信定义：Challenge 的陈述用到、库里又没有的全部定义
  <库名>/…                证明
  Challenge/<名>.lean     陈述，证明写 sorry
  Solution/<名>.lean      同样的陈述，给出证明
  comparator/<名>.json    一个配置：challenge_module、solution_module、theorem_names、permitted_axioms
  comparator/results.json run-all.sh 写入的结果
  scripts/comparator/     setup.sh、run.sh、run-all.sh、landrun-passthrough
  docs/formalization.json npm run lean:status 写入
```

`lean/comparator/results.json`：

```json
{
  "sourcesHash": "sha256…",
  "checkedAt": "2026-12-06",
  "sandbox": "landrun",
  "configs": { "gcd": { "ok": true, "theorems": ["Demo.gcd_greatest"] } }
}
```

`sourcesHash` 是对 `lean/` 下全部 `.lean` 文件（不含 `.lake`、`.tools`）、`lakefile`、`lean-toolchain`、`lake-manifest.json` 与各 comparator 配置按路径排序后的内容取的 SHA-256。`checkedAt` 是运行 comparator 的那台机器当天的日期。`sandbox` 记 `landrun` 或 `passthrough`（没有 Landlock 或没装 `landrun` 时用直通垫片，没有沙箱）。

`lean/docs/formalization.json`：

```json
{
  "schemaVersion": 2,
  "toolchain": "leanprover/lean4:v4.35.0",
  "library": "Demo",
  "sourcesHash": "sha256…",
  "comparator": {
    "fresh": true, "checkedAt": "2026-12-06", "sandbox": "passthrough",
    "configs": [{ "id": "gcd", "file": "comparator/gcd.json", "challenge": "Challenge.Gcd",
                  "solution": "Solution.Gcd", "theorems": ["Demo.gcd_greatest"], "ok": true }]
  },
  "declarations": {
    "Demo.gcd_greatest": {
      "keyword": "theorem", "status": "certified", "config": "gcd",
      "statement": "theorem gcd_greatest (a b : Nat) : …", "doc": "…",
      "occurrences": [
        { "file": "Challenge/Gcd.lean", "line": 13, "sorry": true },
        { "file": "Solution/Gcd.lean", "line": 12, "sorry": false }
      ]
    }
  },
  "nodes": { "gcd-greatest": { "status": "certified" } },
  "sorries": [{ "file": "Challenge/Euclid.lean", "line": 13 }],
  "counts": { "certified": 1, "proved": 1, "defined": 1, "stated": 2, "planned": 3, "library": 4, "informal": 1 }
}
```

`statement` 取自 `Challenge/` 里的那一处（没有就取第一处），从关键字到 `:=` 之前。文件里不记提交号，所以同一份源码总是导出同一个文件；`npm run lean:status -- --check` 用它判断导出是否过期。源码直链的提交号在构建时取。

## 模板版本（`.template.json`）

```json
{
  "repository": "OmniCAS/math-formalization-template",
  "commit": "4d5a835aa6e3a306f701cce7d536fc96b82f731b",
  "files": ["index.html", "scripts/check-content.mjs", "src/main.js"]
}
```

`commit` 是代码所来自的模板提交：不知道时是 `null`，模板检出带着未提交的改动时以 `-dirty` 结尾。`files` 是上一次从模板复制过来的文件。`npm run template:update` 靠 `files` 判断哪些文件是模板的：模板里已经删掉的，项目里也删；项目自己加的文件不动。

## 命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 本地预览（端口见 `site.yaml`）。 |
| `npm run check` | 检查节点表、目录、文献、链接、公式、英文覆盖、Lean 导出是否过期，并跑单元测试。错误要改到没有；提示（还没写的正文、缺的英文、没编入目录的节点）不阻止提交。 |
| `npm run build` | 检查后生成静态站 `dist/`。 |
| `npm run lean:status` | 从 Lean 源码与 comparator 结果导出 `lean/docs/formalization.json`。 |
| `npm run lean:library` | 从节点表的 `library` 生成 `.library-check/LibraryCheck.lean`（不进 Git）；在能跑 Lean 的机器上到 `lean/` 下运行 `lake env lean ../.library-check/LibraryCheck.lean`，它逐个确认声明存在、报告声明真正所在的模块，有问题时失败。 |
| `npm run paper` | 编译论文并生成 `paper/labels.json`。 |
| `npm run papers -- <目录>` | 把外来 PDF 复制到 `public/papers/` 并核对校验和。 |
| `npm run lean:overrides -- <包目录>` | 在构建机上用：按 `lean/lake-manifest.json` 写 `lean/.lake/package-overrides.json`，让 Lake 直接使用该目录下已编译的包。清单里的包在目录下缺一个就报错，检出的版本与清单不符时给出警告。`--out <文件>` 改写到别处。 |
| `npm run init -- --slug … --repo … --library … --title-zh …` | 只在模板的新副本上用一次：把示例换成一个节点的骨架，并改好站名、仓库与 Lean 库名。可选 `--title-en`、`--port`、`--goal <主定理节点 id>`、`--mathlib <版本>`、`--toolchain <工具链>`。 |
| `npm run template:update -- <模板检出的路径>` | 把模板的新版本同步进本项目，并更新 `.template.json`。`--dry-run` 只列出会改什么；`--allow-dirty` 接受带未提交改动的模板检出。 |
| `lean/scripts/comparator/run-all.sh` | 对每个配置运行 comparator，写 `results.json`（在 `lean/` 下运行）。 |
