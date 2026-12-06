# 给在这个仓库里工作的 agent

这是一个数学形式化项目的仓库：Lean 工程在 `lean/`，论文在 `paper/`，网站从 `content/` 生成。

动手之前先读 `.claude/skills/formalization-site/SKILL.md`，改数据之前读同目录的 `references/data-model.md`。

几条不能违反的规则：

- 节点的状态不手写。改了 Lean 源码或 comparator 配置之后运行 `npm run lean:status`；comparator 的结果只由 `lean/scripts/comparator/run-all.sh` 写入 `lean/comparator/results.json`。
- 提交之前 `npm run check` 必须通过。
- `Challenge/` 里的陈述和 `Defs.lean` 里的定义是可信部分，改它们等于改了“证明的是什么”，要单独说明。
- 正文里不写状态，不写作者与原文编号；出处只放在“出处”一段。
