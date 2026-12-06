// Writes lean/comparator/results.json after lean/scripts/comparator/run-all.sh has run every
// configuration. Never write that file by hand: the site shows "certified" from it.
//
// Usage (from run-all.sh): node scripts/record-comparator.mjs <lean dir> <sandbox> <id>=ok|fail …
//   sandbox: landrun | passthrough
import { writeFileSync } from "node:fs";
import path from "node:path";

import { comparatorConfigs, sourcesHash } from "./lib/lean-status-lib.mjs";

const [dirArg, sandbox, ...verdicts] = process.argv.slice(2);
if (!dirArg || !["landrun", "passthrough"].includes(sandbox)) {
  console.error("usage: node scripts/record-comparator.mjs <lean dir> landrun|passthrough <id>=ok|fail …");
  process.exit(2);
}
const dir = path.resolve(dirArg);
const outcome = new Map(verdicts.map(entry => entry.split("=")).map(([id, verdict]) => [id, verdict === "ok"]));
const configs = comparatorConfigs(dir);
const unknown = [...outcome.keys()].filter(id => !configs.some(config => config.id === id));
if (unknown.length) {
  console.error(`record-comparator: unknown configurations: ${unknown.join(", ")}`);
  process.exit(2);
}
const today = new Date();
const checkedAt = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
const results = {
  sourcesHash: sourcesHash(dir),
  checkedAt,
  sandbox,
  configs: Object.fromEntries(configs.map(({ id, config }) => [id, { ok: outcome.get(id) === true, theorems: config.theorem_names ?? [] }])),
};
const file = path.join(dir, "comparator", "results.json");
writeFileSync(file, `${JSON.stringify(results, null, 2)}\n`);
const passed = Object.values(results.configs).filter(c => c.ok).length;
console.log(`record-comparator: wrote ${path.relative(process.cwd(), file)} (${passed}/${configs.length} configurations pass, sandbox ${sandbox}).`);
