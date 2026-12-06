// Compiles the project's paper and records where each \label lands.
//
//   1. paper/main.tex → paper/build/ (tectonic --keep-intermediates; TEX_ENGINE=latexmk for latexmk)
//   2. paper/build/main.pdf → paper/main.pdf
//   3. paper/build/main.aux → paper/labels.json  { "labels": { "<label>": { page, number, anchor } } }
//
// Usage: node scripts/build-paper.mjs   (npm run paper)
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseAuxLabels } from "./lib/paper-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const paper = path.join(root, "paper");
const build = path.join(paper, "build");
mkdirSync(build, { recursive: true });

function onPath(name) {
  return spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" }).stdout.trim() || null;
}

const engine = process.env.TEX_ENGINE ?? "tectonic";
let command, args;
if (engine === "latexmk") {
  command = onPath("latexmk");
  args = ["-pdf", "-interaction=nonstopmode", "-halt-on-error", `-outdir=${build}`, "main.tex"];
} else if (engine === "tectonic") {
  command = onPath("tectonic") ?? [path.join(os.homedir(), ".local/bin/tectonic")].find(existsSync) ?? null;
  args = ["--keep-intermediates", "--outdir", build, "main.tex"];
} else {
  console.error(`paper: unknown TEX_ENGINE ${engine} (tectonic or latexmk)`);
  process.exit(2);
}
if (!command) {
  console.error(`paper: ${engine} not found (looked on PATH${engine === "tectonic" ? " and in ~/.local/bin" : ""}).`);
  process.exit(1);
}

console.log(`paper: ${path.basename(command)} ${args.join(" ")}`);
const run = spawnSync(command, args, { cwd: paper, stdio: "inherit" });
if (run.status !== 0) {
  console.error(`paper: ${engine} failed (exit ${run.status}).`);
  process.exit(1);
}

copyFileSync(path.join(build, "main.pdf"), path.join(paper, "main.pdf"));
const labels = parseAuxLabels(readFileSync(path.join(build, "main.aux"), "utf8"));
const sorted = Object.fromEntries(Object.keys(labels).sort().map(key => [key, labels[key]]));
writeFileSync(path.join(paper, "labels.json"), `${JSON.stringify({ labels: sorted }, null, 2)}\n`);
console.log(`paper: wrote paper/main.pdf and paper/labels.json (${Object.keys(sorted).length} labels).`);
