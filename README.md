# 数学形式化网站模板

把一个问题或一篇文章形式化，会留下一个通过 comparator 校验的 Lean 仓库和一篇论文。这个模板让同一个仓库顺便长出一个网站：

- 推进时，它是进展看板：证明的依赖图，每个节点按 Lean 状态着色。
- 做完后，它是读懂这套数学的地方：一本按章节展开的书、可在站内阅读的论文、文献。

仓库自带一个小示例（算术基本定理，Lean 只用核心库），故意停在半路，各种状态都能看到。

## 要素

| 要素 | 页面 | 来源 |
| --- | --- | --- |
| 书 | 左目录、中正文、右栏节点卡 | `content/book.yaml`、`content/book/*.md` |
| 论文 | 文献列表与 PDF 阅读器，右栏列出当前页上的陈述 | `content/papers.yaml`、`paper/main.tex` |
| 依赖图 | 按状态着色的 DAG，点节点在右栏展开 | `content/nodes.yaml` |
| Lean | 声明、状态、comparator 结果、`sorry` 清单 | `lean/` |

四个视图共用一张节点表 `content/nodes.yaml`。节点的状态（未开始、已陈述、已定义、已证明、已认证、库中已有、不形式化）由脚本从 Lean 源码和 comparator 结果推导，不手写。写出来的定义是“已定义”，不进进度条，单独计数。

## 开始

需要 Node 24。

```bash
npm install
```

```bash
npm run dev
```

打开 <http://localhost:10376>（端口在 `site.yaml` 里）。其余命令：

| 命令 | 作用 |
| --- | --- |
| `npm run check` | 检查数据、链接、公式、Lean 导出是否过期，并跑单元测试；缺英文正文的提示范围由 `site.yaml` 的 `englishRequired` 定（`all`、`mainline`、`none` 或节点列表） |
| `npm run build` | 检查后生成静态站 `dist/` |
| `npm run lean:status` | 从 Lean 源码与 comparator 结果导出 `lean/docs/formalization.json` |
| `npm run lean:library` | 生成 `.library-check/LibraryCheck.lean`，在 Lean 机器上用 `lake env lean` 核对节点表 `library:` 的名字与模块 |
| `npm run lean:overrides -- <包目录>` | 按 `lean/lake-manifest.json` 写 `lean/.lake/package-overrides.json`，让 Lake 用另一台机器上已构建好的共享包，不做 git 操作 |
| `npm run paper` | 编译 `paper/main.tex`（默认用 tectonic），生成 `paper/labels.json` |
| `npm run papers -- <目录>` | 把外来 PDF 复制到 `public/papers/` 并核对校验和 |
| `npm run template:update -- <模板目录> [--dry-run] [--allow-dirty]` | 在用模板建的项目里运行：把新版模板拉进来，记入 `.template.json` |

Lean 工程在 `lean/`：`lake build` 构建，`scripts/comparator/setup.sh` 准备 comparator，`scripts/comparator/run-all.sh` 运行它并记录结果。

## 用它起一个新站

用本仓库建一个新仓库，`npm install` 之后运行一次初始化，把示例换成一个节点的骨架：

```bash
npm run init -- --slug my-theorem --repo OmniCAS/my-theorem --library MyTheorem --title-zh "我的定理" --title-en "My theorem" --mathlib v4.35.0
```

可选参数：`--goal <节点 id>`（主定理节点的 id，默认 `main-theorem`），`--mathlib <rev>`（加上 Mathlib 依赖；`<rev>` 是 `v4.x.y` 时工具链随之设为 `leanprover/lean4:<rev>`，否则要给 `--toolchain`），`--toolchain <工具链>`，`--port <n>`。初始化之后、第一次构建之前要有 `lean/lake-manifest.json`：在能联网的机器上 `lake update` 一次，或从同一 Mathlib 版本的项目复制并改掉 `name`。init 写下 `.template.json`（模板仓库、提交号、模板管理的文件），以后用 `npm run template:update -- <模板目录>` 拉新版模板：它只覆盖 `src/`、`scripts/`、`lean/scripts/`、`index.html`、`vite.config.js` 与 skill，合并 `package.json` 的脚本与依赖，不碰内容、论文与 Lean 源码；之后运行 `npm install`（依赖变了时）、`npm run lean:status`、`npm run check`。

之后怎么配置、各阶段改哪些文件、写作规则，都在 skill 里：

- [`.claude/skills/formalization-site/SKILL.md`](.claude/skills/formalization-site/SKILL.md)：流程与规则
- [`.claude/skills/formalization-site/references/data-model.md`](.claude/skills/formalization-site/references/data-model.md)：字段、状态判定、文件格式

在这个仓库里开 Claude Code 会话，skill 会被自动发现。

## 目录

```text
site.yaml                 站名、仓库、主定理、首页
content/
  nodes.yaml              节点表
  book.yaml               书的目录
  book/<id>.md            每一节的正文（英文在 content/en/book/）
  papers.yaml             文献
paper/                    本项目的论文：main.tex、main.pdf、labels.json
lean/                     Lean 工程：<库>/、Challenge/、Solution/、comparator/
src/                      站点前端
scripts/                  检查、导出、论文与 PDF 的脚本
```
