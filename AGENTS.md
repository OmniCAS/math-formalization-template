# 给在这个仓库里工作的 agent

这是一个数学形式化项目的仓库：Lean 工程在 `lean/`，论文在 `paper/`，网站从 `content/` 生成。

动手之前先读 `.claude/skills/formalization-site/SKILL.md`；改数据之前读同目录的 `references/data-model.md`，写 Lean 之前读 `references/lean-workflow.md`。

几条不能违反的规则：

- 节点的状态不手写。改了 Lean 源码或 comparator 配置之后运行 `npm run lean:status`；comparator 的结果只由 `lean/scripts/comparator/run-all.sh` 写入 `lean/comparator/results.json`。
- 提交之前 `npm run check` 必须通过。
- `Challenge/` 里的陈述和 `Defs.lean` 里的定义是可信部分，改它们等于改了“证明的是什么”，要单独说明。写证明时发现陈述有错或证不出来，停下来报告，不自己改。
- `src/`、`scripts/`、`lean/scripts/` 和 skill 是模板的代码，用 `npm run template:update` 从模板同步，不在项目里改。
- 正文里不写状态，不写作者与原文编号；出处只放在“出处”一段。
