// Exports the formalization status for the site: reads content/nodes.yaml, the Lean sources in
// lean/ and the comparator results, and writes lean/docs/formalization.json.
//
// Usage: node scripts/lean-status.mjs [--check]
//   --check  writes nothing; exits 1 when the file on disk differs from a fresh export.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import yaml from "js-yaml";

import { exportFromDisk, STATUSES } from "./lib/lean-status-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = yaml.load(readFileSync(path.join(root, "site.yaml"), "utf8"));
const leanDir = path.join(root, site.lean?.dir ?? "lean");
const nodes = yaml.load(readFileSync(path.join(root, "content/nodes.yaml"), "utf8")).nodes ?? [];
const output = path.join(leanDir, "docs", "formalization.json");
const rel = path.relative(root, output);

const data = exportFromDisk({ dir: leanDir, nodes, library: site.lean?.library ?? null });
const text = `${JSON.stringify(data, null, 2)}\n`;
const summary = `${STATUSES.map(status => `${status} ${data.counts[status]}`).join(", ")}; ${data.sorries.length} sorry; comparator ${data.comparator.fresh ? "fresh" : "not fresh"}`;

if (process.argv.includes("--check")) {
  if (!existsSync(output) || readFileSync(output, "utf8") !== text) {
    console.error(`lean:status: ${rel} is out of date; run \`npm run lean:status\`.`);
    process.exit(1);
  }
  console.log(`lean:status: ${rel} is up to date (${summary}).`);
} else {
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, text);
  console.log(`lean:status: wrote ${rel} (${summary}).`);
  const missing = Object.entries(data.declarations).filter(([, d]) => !d.occurrences.length).map(([name]) => name);
  if (missing.length) console.log(`  not found in the sources (planned): ${missing.join(", ")}`);
}
