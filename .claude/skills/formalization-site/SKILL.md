---
name: formalization-site
description: 搭建或更新数学形式化项目的网站：一本书（book）、可交互的论文（paper）、依赖图（DAG）和 Lean 状态。用于从本模板起一个新站，或在形式化推进之后更新节点、Lean 状态、论文和正文。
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

节点的状态不手写。`npm run lean:status` 从 Lean 源码和 comparator 结果推导：未开始 → 已陈述 → 已证明 → 已认证，另有“库中已有”和“不形式化”。字段、状态的判定规则和各文件的格式见 [数据模型](references/data-model.md)，动数据之前先读它。

## 从模板起一个新站

1. 用本仓库建新仓库（GitHub 的 Use this template，或复制后删掉 `.git`），`npm install`。
2. 运行一次初始化：

   ```bash
   npm run init -- --slug my-theorem --repo OmniCAS/my-theorem --library MyTheorem --title-zh "我的定理" --title-en "My theorem" --port 10380
   ```

   它把示例换成一个节点的骨架：`site.yaml` 填好站名与仓库；节点表、目录、文献清空，只留一个占位的主定理；`paper/main.tex` 换成空的论文骨架；Lean 库名 `Demo` 改成 `--library` 给的名字，留下 `Defs.lean` 和带一条占位陈述的 `Challenge/Main.lean`。脚本只能在模板的新副本上运行，跑完会删掉自己。
3. 需要 Mathlib 就在 `lean/lakefile.toml` 里加依赖，然后 `cd lean && lake build`。
4. `npm run lean:status && npm run check && npm run dev`。这时站上有一个“已陈述”的节点，之后按下面的阶段往里填。

## 随形式化推进

各阶段可以交叉，第 2 到 4 步通常按节点滚动。每一步做完，站上就多一点东西。

| 阶段 | 做什么 | 改哪里 | 跑什么 | 站上的变化 |
| --- | --- | --- | --- | --- |
| 0 立项 | 定主定理，登记原文 | `site.yaml`；`content/papers.yaml` 加一条 `role: source`（许可证允许就托管 PDF） | `npm run papers -- <目录>` | 首页有问题的陈述，文献页能读原文 |
| 1 蓝图 | 通读原文，把证明拆成节点和依赖，排进章节 | `content/nodes.yaml`（`deps`、`sources` 带页码）；`content/book.yaml` | `npm run check` | 依赖图成形，全部“未开始”；每个节点已有页面；阅读器每页列出节点 |
| 2 陈述 | 写可信定义和 Challenge | `lean/<库>/Defs.lean`、`lean/Challenge/*.lean`；节点加 `lean`，库里现成的加 `library` | `lake build`、`npm run lean:status` | 节点变“已陈述”“已定义”“库中已有” |
| 3 证明 | 写证明和 Solution | `lean/<库>/*.lean`、`lean/Solution/*.lean` | 同上 | 变“已证明”，Lean 页的 `sorry` 清单变短 |
| 4 认证 | 配 comparator 并运行 | `lean/comparator/<名>.json` | `lean/scripts/comparator/run-all.sh`、`npm run lean:status` | 变“已认证” |
| 5 成文 | 写论文，每条陈述加 `\label` | `paper/main.tex`；节点加 `label` | `npm run paper` | 文献页出现本项目的论文；节点卡有“论文第 p 页”；阅读器按页列节点 |
| 6 成书 | 写每一节的正文和英文 | `content/book/<id>.md`、`content/en/book/<id>.md` | `npm run check` | “尚未撰写”的提示逐节消失 |

每次实质推进后：`npm run lean:status && npm run check`，通过再提交。Lean 源码一改，旧的 comparator 结果就过期，“已认证”会退回“已证明”，直到重新运行 `run-all.sh`；这是有意的。

## 写节点

- **粒度。** 原文编号的每条定义、引理、定理一个节点；读者需要的前置概念各一个节点，放在书的第一部分，库里已有的也要有。只在 Lean 证明内部用到的辅助引理不设节点。
- **陈述只写一处。** `statement` 是书页顶部、右栏卡片、依赖图面板共用的文字，正文里不再抄。
- **依赖写直接的。** `deps` 只列证明或陈述直接用到的节点，传递的不写；图上默认只画传递约化后的边。
- **一条原文定理拆成几个 Lean 目标**时，把它们都列进 `lean`。节点的状态取最弱的一个，所以全部认证之后节点才显示“已认证”。
- **Lean 的陈述比原文弱**（只证了特殊情形、多了假设）时，在 `note` 里写清楚差在哪里。

## 写正文

- 书是给人读懂的：直观理解、证明、能手算的例子、在整个证明里的作用、形式化里怎么写、出处。论文是紧凑的学术写法。两者不互相替代，都要有。
- 正文里不写状态（“已证明”“已通过 comparator”）。状态由右栏和标记显示，写进正文迟早会过期。
- 正文里直接讲数学，不写“某某的论文第几条说”。作者、原文编号、页码只出现在最后的“出处”一段和节点的 `sources` 里。
- 前置知识按教材的写法单独成章，不假设读者已经会。

## 说结论时的分寸

- “已证明”只是文本检查，只有“已认证”经过 comparator 核对。对外说“已在 Lean 里证明”之前，确认主定理的节点是“已认证”，并且自己读过 `Challenge/` 里的陈述和 `Defs.lean` 里的定义，确认它们说的就是原文的那条定理。
- 没形式化的部分照实标：`formalize: false`，或者留在“未开始”。算出来的、书面证明的、Lean 认证的，是三种不同的证据，不要合并成一句“已验证”。
- 没有 Landlock 的系统（macOS）上 comparator 用直通垫片运行，没有沙箱，`results.json` 会记 `passthrough`。只用它检查自己写的证明。

## 检查与交付

- `npm run check` 查节点表、目录、文献、站内链接、每个公式能否渲染、Lean 导出是否过期，并报告还没写正文和缺英文的节点。
- `npm run build` 生成纯静态的 `dist/`，其中 `version.json` 记提交号。部署不在模板之内。
- 改完界面或数据，在浏览器里走一遍：首页 → 书里一节（右栏的依赖、Lean、论文链接）→ 依赖图上点一个节点（卡片在右栏打开，点依赖仍在右栏）→ 从节点卡跳到论文那一页 → 阅读器右栏点一个节点 → Lean 页。再切一次英文，看一次窄屏。

## 界面上要保持的习惯

- 书页三栏：左目录，中正文，右栏放本页提纲和节点卡。首页短，一栏。
- 在侧栏里点开的内容留在侧栏里（依赖图右栏、阅读器右栏），带返回；只有“在正文中打开”才离开当前页。
- 六种状态的颜色全站一致：目录里的圆点、标记、图上的节点、进度条。
