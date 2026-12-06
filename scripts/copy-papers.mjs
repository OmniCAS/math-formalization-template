// Copies the project's own paper into public/papers/: every `role: own` entry of
// content/papers.yaml with a `source` (a path in this repository, e.g. paper/main.pdf) and a
// `file` is copied to public/papers/<file>. Runs at the start of `npm run dev` and `npm run build`,
// so a build always carries the PDF of its commit. The copies are git-ignored.
// Usage: node scripts/copy-papers.mjs
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import yaml from "js-yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const papers = (yaml.load(readFileSync(path.join(root, "content/papers.yaml"), "utf8")).papers ?? [])
  .filter(paper => paper.role === "own" && paper.source && paper.file);
mkdirSync(path.join(root, "public/papers"), { recursive: true });
for (const { id, source, file } of papers) {
  const from = path.join(root, source);
  if (!existsSync(from)) {
    console.error(`content/papers.yaml: ${id}: the source ${source} does not exist (run \`npm run paper\`).`);
    process.exit(1);
  }
  copyFileSync(from, path.join(root, "public/papers", file));
}
console.log(`copy-papers: ${papers.length} own paper(s) copied into public/papers/ (${papers.map(paper => paper.file).join(", ") || "none"}).`);
