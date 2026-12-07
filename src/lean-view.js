// The Lean page (#/lean): toolchain and sources, comparator results, the nodes by chapter with
// their declarations, the list of `sorry`, and what each status means.
import { chapters, unplacedNodes } from "./book.js";
import { formalization, kindLabel, nodeById, nodeStatus, STATUSES } from "./data.js";
import { tr } from "./i18n.js";
import { escapeHTML, mathText } from "./markdown.js";
import { statusChip, statusDot } from "./node-card.js";
import { githubUrl, LEAN_DIR, site } from "./site.js";

const MEANING = {
  certified: ["已证明，声明列在某个 comparator 配置里，comparator 对当前这份源码的核对通过。这是唯一由机器核对过的结论。", "Proved, listed in a comparator configuration, and comparator passed on exactly the current sources. The only status checked by a machine."],
  proved: ["Challenge/ 之外有一处不含 sorry 的证明。这只是源码的文本检查：它依赖的引理可能还有 sorry。", "Outside Challenge/ there is a proof without sorry. This is only a text check of the sources: lemmas it uses may still contain sorry."],
  defined: ["定义类声明（def、structure、inductive、abbrev、class、instance）已经写出，不含 sorry。定义是可信部分，comparator 不核对它，所以没有“已认证”这一档；进度条不计入定义，单独列出条数。", "A definition (def, structure, inductive, abbrev, class, instance) is written out without sorry. Definitions are the trusted part and comparator does not check them, so they are never certified; the progress bar leaves them out and gives their number apart."],
  stated: ["声明已在源码里，但每一处证明都是 sorry（通常只在 Challenge/ 里）；axiom 也算这一档。", "The declaration is in the sources but every proof of it is sorry (usually only in Challenge/); an axiom counts here too."],
  planned: ["还没有 Lean 声明，或列出的声明在源码里还找不到。", "No Lean declaration yet, or the listed declaration is not in the sources yet."],
  library: ["没有本项目的声明，直接用 Lean 库里已有的。", "No declaration of this project; the Lean library already has it."],
  informal: ["不打算形式化（例子、说明、超出范围的内容）。", "Not to be formalized (examples, remarks, material out of scope)."],
};

function declarationsCell(node) {
  const names = node.lean.map(name => {
    const decl = formalization.declarations?.[name];
    const first = decl?.occurrences?.find(o => !o.file.startsWith("Challenge/")) ?? decl?.occurrences?.[0];
    return first ? `<a href="${githubUrl(`${LEAN_DIR}/${first.file}`, first.line)}" target="_blank" rel="noopener"><code>${escapeHTML(name)}</code></a>` : `<code class="muted">${escapeHTML(name)}</code>`;
  });
  const library = node.library.map(entry => `<code class="muted" title="${escapeHTML(entry.module ?? "")}">${escapeHTML(entry.name)}</code>`);
  return [...names, ...library].join(" ") || "—";
}

function rows(list) {
  return list.map(({ id, number }) => {
    const node = nodeById.get(id);
    return `<tr><td class="num">${escapeHTML(number)}</td><td>${statusDot(nodeStatus(id))}<a href="#/n/${id}">${mathText(node.title)}</a></td><td>${escapeHTML(kindLabel(node.kind))}</td><td>${statusChip(nodeStatus(id))}</td><td class="decls">${declarationsCell(node)}</td></tr>`;
  }).join("");
}

export function viewLean() {
  const f = formalization, c = f.comparator ?? { configs: [] };
  const head = `<tr><th>${tr("编号", "No.")}</th><th>${tr("节点", "Node")}</th><th>${tr("类型", "Kind")}</th><th>${tr("状态", "Status")}</th><th>${tr("声明", "Declarations")}</th></tr>`;
  const groups = chapters.map(chapter => {
    const list = chapter.sections.filter(entry => entry.kind === "node" && nodeById.has(entry.key)).map(entry => ({ id: entry.key, number: entry.number }));
    return list.length ? `<tr class="group"><th colspan="5">${escapeHTML(`${chapter.label} · ${chapter.title}`)}</th></tr>${rows(list)}` : "";
  }).join("");
  const unplaced = unplacedNodes().map(node => ({ id: node.id, number: "" }));
  const configs = c.configs.map(config => `<tr>
      <td><a href="${githubUrl(`${LEAN_DIR}/${config.file}`)}" target="_blank" rel="noopener"><code>${escapeHTML(config.id)}</code></a></td>
      <td><code>${escapeHTML(config.challenge ?? "")}</code><br><code>${escapeHTML(config.solution ?? "")}</code></td>
      <td>${config.theorems.map(name => `<code>${escapeHTML(name)}</code>`).join("<br>")}</td>
      <td>${config.ok === true ? `<span class="chip st st-certified">${tr("通过", "Pass")}</span>` : config.ok === false ? `<span class="chip fail">${tr("未通过", "Fail")}</span>` : `<span class="muted">${tr("未运行", "Not run")}</span>`}</td>
      <td>${escapeHTML(c.checkedAt ?? "—")}</td><td>${escapeHTML(c.sandbox ?? "—")}</td></tr>`).join("");
  const sorries = (f.sorries ?? []).map(s => `<li><a href="${githubUrl(`${LEAN_DIR}/${s.file}`, s.line)}" target="_blank" rel="noopener"><code>${escapeHTML(s.file)}:${s.line}</code></a></li>`).join("");
  return `<div class="page narrow lean">
    <h1>Lean</h1>
    <dl class="facts">
      <dt>${tr("工具链", "Toolchain")}</dt><dd><code>${escapeHTML(f.toolchain ?? "—")}</code></dd>
      <dt>${tr("库", "Library")}</dt><dd><code>${escapeHTML(f.library ?? "—")}</code> · <a href="https://github.com/${site.repository}/tree/${site.branch ?? "main"}/${LEAN_DIR}" target="_blank" rel="noopener">${tr("源码", "Sources")} ↗</a></dd>
      <dt>${tr("源码校验和", "Sources hash")}</dt><dd><code title="${escapeHTML(f.sourcesHash ?? "")}">${escapeHTML((f.sourcesHash ?? "—").slice(0, 12))}</code></dd>
    </dl>
    <h2>comparator</h2>
    ${c.fresh ? "" : `<p class="warning">${c.checkedAt
      ? tr(`comparator 的结果（${c.checkedAt}）是对另一份源码记录的：源码改过之后还没有重新运行。在重新运行 run-all.sh 之前，原来已认证的条目显示为已证明。`, `The comparator results (${c.checkedAt}) were recorded for different sources: the sources changed since. Until run-all.sh is run again, certified items are shown as proved.`)
      : tr("还没有 comparator 结果（lean/comparator/results.json）。运行 lean/scripts/comparator/run-all.sh。", "No comparator results yet (lean/comparator/results.json). Run lean/scripts/comparator/run-all.sh.")}</p>`}
    ${configs ? `<div class="table-wrap"><table><tr><th>${tr("配置", "Config")}</th><th>Challenge / Solution</th><th>${tr("定理", "Theorems")}</th><th>${tr("结果", "Verdict")}</th><th>${tr("日期", "Checked")}</th><th>${tr("沙箱", "Sandbox")}</th></tr>${configs}</table></div>` : `<p class="muted">${tr("还没有 comparator 配置。", "No comparator configuration yet.")}</p>`}
    ${c.sandbox === "passthrough" ? `<p class="muted small">${tr("passthrough：运行的机器上没有 landrun 沙箱（macOS，或没装 landrun 的 Linux），改用直通垫片，没有隔离；只适合核对本仓库自己的证明。", "passthrough: the machine had no landrun sandbox (macOS, or Linux without landrun installed), so the pass-through shim was used, without isolation; fine for this repository's own proofs only.")}</p>` : ""}
    <h2>${tr("节点", "Nodes")}</h2>
    <div class="table-wrap"><table class="nodes-table">${head}${groups}${unplaced.length ? `<tr class="group"><th colspan="5">${tr("未编入目录", "Not in the contents")}</th></tr>${rows(unplaced)}` : ""}</table></div>
    <h2>sorry <small class="muted">${(f.sorries ?? []).length}</small></h2>
    ${sorries ? `<ul class="sorry-list">${sorries}</ul>` : `<p class="muted">${tr("源码里没有 sorry。", "No sorry in the sources.")}</p>`}
    <h2>${tr("状态的含义", "What the statuses mean")}</h2>
    <dl class="meanings">${STATUSES.map(status => `<dt>${statusChip(status)}</dt><dd>${escapeHTML(tr(...MEANING[status]))}</dd>`).join("")}</dl>
    <p class="small">${tr("可靠的结论只有“已认证”。源码一改，校验和就变，所有“已认证”退回“已证明”，直到重新运行 comparator。", "Only “certified” is a reliable conclusion. Any change to the sources changes the hash, and every certified item falls back to proved until comparator is run again.")}</p>
  </div>`;
}
