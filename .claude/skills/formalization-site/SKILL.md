---
name: formalization-site
description: 搭建或更新数学形式化项目的网站：一本书（book）、可交互的论文（paper）、依赖图（DAG）和 Lean 状态。用于从本模板起一个新站，在形式化推进之后更新节点、Lean 状态、论文和正文，或把模板的新版本同步进已有的站。
---

# 数学形式化网站

把一个问题或一篇文章形式化，会留下两样东西：通过 comparator 校验的 Lean 仓库，和一篇汇总整个证明的论文。这个模板让同一个仓库顺便长出一个网站。网站有两个用途，先后不同：

- **推进时是进展看板。** 依赖图上每个节点按 Lean 状态着色，一眼看出哪些已认证、哪些只有陈述、下一步该做哪个。
- **做完后是读懂这套数学的地方。** 一本带前置知识、按章节展开的书；一篇可以在站内翻页、每页列出相关陈述的论文；文献。

所以网站从第一天就建，内容跟着形式化长，不是最后才补的展示页。

## 四个要素，一张表

`content/nodes.yaml` 是唯一的清单：每条定义、引理、定理一个节点，有稳定的 `id`。四个视图都从它取数。

| 视图 | 路由 | 回答什么 | 另外读的文件 |
| --- | --- | --- | --- |
| 书 | `#/book`、`#/n/<id>` | 这条陈述是什么意思，为什么成立 | `content/book.yaml`、`content/book/<id>.md` |
| 依赖图 | `#/dag` | 证明怎样搭起来，做到哪一步 | `lean/docs/formalization.json` |
| 论文 | `#/papers`、`#/paper/<id>` | 原文与本项目论文怎么写，在第几页 | `content/papers.yaml`、`paper/labels.json` |
| Lean | `#/lean` | 机器检查了什么 | `lean/docs/formalization.json` |

节点的状态不手写。`npm run lean:status` 从 Lean 源码和 comparator 结果推导：定理走“未开始 → 已陈述 → 已证明 → 已认证”，定义写出来是“已定义”，另有“库中已有”和“不形式化”。

动手之前读对应的参考：

- [数据模型](references/data-model.md)：每个文件的字段、状态的判定规则、全部命令。改数据之前读。
- [Lean 工程](references/lean-workflow.md)：可信部分怎么写、Mathlib、在另一台机器上构建、comparator。写 Lean 之前读。

## 从模板起一个新站

1. 克隆本仓库，`npm install`。先不要改 remote：初始化靠它认出这是模板的克隆，才能记下模板的提交号。（用 GitHub 的 Use this template 建的仓库也可以，只是提交号记为未知，第一次同步模板时补上。）
2. 运行一次初始化，单独提交，然后把 remote 换成新仓库：

   ```bash
   npm run init -- --slug my-theorem --repo OmniCAS/my-theorem --library MyTheorem --title-zh "我的定理" --title-en "My theorem" --port 10380 --goal my-theorem --mathlib v4.35.0
   ```

   它把示例换成一个节点的骨架：`site.yaml` 填好站名与仓库；节点表、目录、文献清空，只留一个占位的主定理；`paper/main.tex` 换成空的论文骨架；Lean 库名 `Demo` 改成 `--library` 给的名字，留下 `Defs.lean` 和带一条占位陈述的 `Challenge/Main.lean`；`.template.json` 记下模板的提交号。脚本只能在模板的新副本上运行，跑完会删掉自己。两个可选参数：

   - `--goal <id>`：主定理节点的 id，缺省 `main-theorem`。现在就起一个有意义的名字，id 定下后不改。对应的 Lean 名是库名加上这个 id（连字符换成下划线），如 `MyTheorem.my_theorem`。
   - `--mathlib <版本>`：在 `lean/lakefile.toml` 里加上 Mathlib 依赖，`Defs.lean` 以 `import Mathlib` 开头，工具链设成同一版本（版本不是 `v4.x.y` 这种发布标签时，另给 `--toolchain`）。不用 Mathlib 就不写。
3. 准备 Lean 的构建。用了 `--mathlib` 的话，先要补上 `lean/lake-manifest.json`；本机不跑 Lean 的话，在另一台机器上构建。两件事都见 [Lean 工程](references/lean-workflow.md)。
4. `npm run lean:status && npm run check && npm run dev`。这时站上有一个“已陈述”的节点，之后按下面的阶段往里填。

## 随形式化推进

第 2 到 4 步通常按节点滚动，其余按顺序。每一步做完，站上就多一点东西；每个阶段至少一个提交，仓库的历史就是项目怎么长出来的记录。

| 阶段 | 做什么 | 改哪里 | 跑什么 | 站上的变化 |
| --- | --- | --- | --- | --- |
| 0 立项 | 定主定理，登记出处 | 占位节点改成主定理的标题与陈述；`site.yaml` 的 `tagline`、`about`；`content/book/intro.md` 写导言的第一稿；`content/papers.yaml` 加出处 | `npm run check` | 首页有问题的陈述，点“正文”先看到导言，文献页有出处 |
| 1 书面证明与蓝图 | 先写出完整的自然语言证明，每条陈述加 `\label`；再照着它拆成节点和依赖，排进章节 | `paper/main.tex`；`content/nodes.yaml`（`deps`、`label`、`sources`）；`content/book.yaml`；`site.yaml` 的 `mainline` | `npm run paper`、`npm run check` | 依赖图成形，全部“未开始”；每个节点已有页面；论文可读，每页列出节点 |
| 2 陈述 | 写可信定义和 Challenge；库里现成的结论登记 `library` | `lean/<库>/Defs.lean`、`lean/Challenge/*.lean`；节点加 `lean` 或 `library` | 构建 Challenge、`npm run lean:library`、`npm run lean:status` | 节点变“已陈述”“已定义”“库中已有” |
| 3 证明 | 写证明和 Solution | `lean/<库>/*.lean`、`lean/Solution/*.lean` | 构建、`npm run lean:status` | 变“已证明”，Lean 页的 `sorry` 清单变短 |
| 4 认证 | 配 comparator 并运行 | `lean/comparator/<名>.json` | `lean/scripts/comparator/run-all.sh`、`npm run lean:status` | 变“已认证” |
| 5 定稿论文 | 让论文与 Lean 对齐：形式化走了别的路就改正文；加“形式化”一节，列出 Lean 名与 comparator 配置 | `paper/main.tex` | `npm run paper` | 节点卡上的页码更新 |
| 6 成书 | 写每一节的正文，把导言补全，再写英文 | `content/book/<id>.md`、`content/book/intro.md`、`content/en/book/<id>.md` | `npm run check` | “尚未撰写”的提示逐节消失 |

三点说明：

- **先有书面证明，再形式化。** 蓝图的节点是从证明里拆出来的，可信的陈述要对着证明核对，Lean 证明照着它写。跳过这一步，后面每一步都在猜。阶段 1 的论文只需要是完整、能编译的草稿，阶段 5 再定稿。
- **`label` 要先编译论文。** 节点的 `label` 必须出现在 `paper/labels.json` 里，否则 `npm run check` 报错，所以先 `npm run paper`，再往节点表里写 `label`。
- **源码一改，认证就过期。** Lean 源码或 comparator 配置有任何改动，“已认证”都会退回“已证明”，直到重新运行 `run-all.sh`。这是有意的：站上的“已认证”永远指当前这份源码。

每次实质推进后：`npm run lean:status && npm run check`，通过再提交。

## 写节点

- **粒度。** 原文编号的每条定义、引理、定理一个节点；读者需要的前置概念各一个节点，放在书的第一部分，库里已有的也要有。只在 Lean 证明内部用到的辅助引理不设节点。
- **陈述只写一处。** `statement` 是书页顶部、右栏卡片、依赖图面板共用的文字，正文里不再抄。
- **依赖写直接的。** `deps` 只列证明或陈述直接用到的节点，传递的不写；图上默认只画传递约化后的边。
- **要认证的结论都要进 `Challenge/`。** 只在库文件里证明、没有写进 Challenge 的定理停在“已证明”。蓝图里打算认证的每个定理类节点，都要有一条 Challenge 陈述。
- **一条原文定理拆成几个 Lean 目标**时，把它们都列进 `lean`。节点的状态取最弱的一个，所以全部认证之后节点才显示“已认证”。
- **定义节点**写出来就是“已定义”，不会变成“已认证”：定义是可信部分，comparator 不检查它，要靠人读。
- **Lean 的陈述比原文弱**（只证了特殊情形、多了假设）时，在 `note` 里写清楚差在哪里。
- **出处不是一篇可托管的 PDF**（题库里的一道题、另一个 Lean 仓库里的声明、许可证不允许转载的文章）时，照样在 `content/papers.yaml` 登记，`file: null`，给 `url`；节点的 `sources` 里 `ref` 写题号或声明全名，不写 `page`。

## 写正文

- 书是给人读懂的：直观理解、证明、能手算的例子、在整个证明里的作用、形式化里怎么写、出处。论文是紧凑的学术写法。两者不互相替代，都要有。
- **导言是书的第一页。** 点“正文”进来看到的是导言（`content/book/intro.md`），不是目录；目录在左栏。导言回答四件事：问题是什么（最好带一个能手算的例子）；为什么值得关心，已知什么；这本书证明了什么，证明走哪条路；各部分讲什么，哪些读者可以从哪里读起。立项时写第一稿，成书时补全。
- 正文里不写状态（“已证明”“已通过 comparator”），导言也一样。状态由右栏和标记显示，写进正文迟早会过期。
- 正文里直接讲数学，不写“某某的论文第几条说”。作者、原文编号、页码只出现在最后的“出处”一段和节点的 `sources` 里。
- 前置知识按教材的写法单独成章，不假设读者已经会。
- 凭记忆写下的事实（教材里的定理编号、某个界的数值、已知结果的年份）要对着出处核实；核实不了就不写具体数字。
- 英文可以后补。`site.yaml` 的 `englishRequired` 决定 `npm run check` 对哪些页面提示缺英文：`all`（缺省）、`mainline`、`none`，或一个 id 列表。

## 说结论时的分寸

- “已证明”只是文本检查，只有“已认证”经过 comparator 核对。对外说“已在 Lean 里证明”之前，确认主定理的节点是“已认证”，并且自己读过 `Challenge/` 里的陈述和 `Defs.lean` 里的定义，确认它们说的就是原文的那条定理。
- 没形式化的部分照实标：`formalize: false`，或者留在“未开始”“已陈述”。算出来的、书面证明的、Lean 认证的，是三种不同的证据，不要合并成一句“已验证”。
- 没有 Landlock 的系统上 comparator 用直通垫片运行，没有沙箱，`results.json` 会记 `passthrough`。只用它检查自己写的证明，汇报结果时说明这一点。

## 检查与交付

- `npm run check` 查节点表、目录、文献、站内链接、每个公式能否渲染、Lean 导出是否过期，并报告还没写正文和缺英文的页面。
- `npm run build` 生成纯静态的 `dist/`，其中 `version.json` 记提交号。部署不在模板之内。
- 改完界面或数据，在浏览器里走一遍：首页 → 点“正文”（先看到导言）→ 书里一节（右栏的依赖、Lean、论文链接）→ 依赖图上点一个节点（卡片在右栏打开，点依赖仍在右栏）→ 从节点卡跳到论文那一页 → 阅读器右栏点一个节点 → Lean 页。再切一次英文，看一次窄屏。

## 同步模板的新版本

模板的代码（`src/`、`scripts/`、`lean/scripts/`、`index.html`、`vite.config.js`、本 skill）归模板所有，项目里不要改；发现通用的问题，在模板里修，再同步过来。一定要先在项目里修时，单独提交，提交说明以 `template:` 开头，方便移回模板。

```bash
npm run template:update -- ../math-formalization-template --dry-run
```

去掉 `--dry-run` 就执行。它把上面这些路径换成模板里的版本，合并 `package.json` 的 `scripts` 与依赖，并在 `.template.json` 里记下模板的提交号；`site.yaml`、`content/`、`paper/`、Lean 源码、`README.md`、`AGENTS.md` 都不动。模板检出里有未提交的改动时它会拒绝执行。之后按它的提示 `npm install`（依赖变了时）、`npm run lean:status`、`npm run check`，再提交。

项目是用还没有这条命令的旧模板建的，就直接运行模板里的脚本：`node ../math-formalization-template/scripts/template-update.mjs ../math-formalization-template`。

## 界面上要保持的习惯

- 书页三栏：左目录，中正文，右栏放本页提纲和节点卡。点“正文”进来是导言，没有单独的目录页。首页短，一栏。
- 在侧栏里点开的内容留在侧栏里（依赖图右栏、阅读器右栏），带返回；只有“在正文中打开”才离开当前页。
- 七种状态的颜色全站一致：目录里的圆点、标记、图上的节点、进度条。
