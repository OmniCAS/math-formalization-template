// Copies the external PDFs named in content/papers.yaml (`file` with a `sha256`) from a local
// folder into public/papers/ and checks every file against its SHA-256. The PDFs are not in Git.
// Usage: node scripts/sync-papers.mjs <folder containing the PDFs>   (npm run papers -- <folder>)
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

import yaml from "js-yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = process.argv[2];
if (!from) {
  console.error("Usage: npm run papers -- <folder containing the PDFs>");
  process.exit(2);
}
const sha256 = file => createHash("sha256").update(readFileSync(file)).digest("hex");
const papers = (yaml.load(readFileSync(path.join(root, "content/papers.yaml"), "utf8")).papers ?? [])
  .filter(paper => paper.role !== "own" && paper.file);
mkdirSync(path.join(root, "public/papers"), { recursive: true });
let copied = 0, present = 0;
const missing = [], mismatched = [], unchecked = [];
for (const { id, file, sha256: digest } of papers) {
  if (!digest) { unchecked.push(id); continue; }
  const target = path.join(root, "public/papers", file);
  if (existsSync(target) && sha256(target) === digest) { present++; continue; }
  const source = path.join(path.resolve(from), file);
  if (!existsSync(source)) { missing.push(file); continue; }
  if (sha256(source) !== digest) { mismatched.push(file); continue; }
  copyFileSync(source, target);
  copied++;
}
console.log(`papers: ${copied} copied, ${present} already present, ${missing.length} missing, ${mismatched.length} with different bytes (of ${papers.length}).`);
for (const name of missing) console.log(`  missing: ${name}`);
for (const name of mismatched) console.log(`  different bytes, not copied: ${name}`);
for (const id of unchecked) console.log(`  no sha256 in content/papers.yaml, not copied: ${id}`);
process.exit(mismatched.length || unchecked.length ? 1 : 0);
