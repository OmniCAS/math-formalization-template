import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import yaml from "js-yaml";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const site = yaml.load(readFileSync(new URL("./site.yaml", import.meta.url), "utf8"));

/** The commit the GitHub source links point at: HEAD, or the branch of site.yaml outside Git. */
function commit() {
  try {
    return execSync("git rev-parse HEAD", { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return site.branch ?? "main";
  }
}
const COMMIT = commit();

export default defineConfig({
  root,
  base: "./",
  clearScreen: false,
  define: { __COMMIT__: JSON.stringify(COMMIT) },
  plugins: [{
    name: "version-json",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: `${JSON.stringify({ commit: COMMIT, built_at: new Date().toISOString() }, null, 2)}\n` });
    },
  }],
  // The Lean build directories are not part of the site.
  optimizeDeps: { entries: ["index.html"] },
  server: {
    port: site.port ?? 10376,
    strictPort: true,
    allowedHosts: true,
    fs: { strict: true, allow: [root] },
    watch: { ignored: ["**/lean/.lake/**", "**/lean/.tools/**", "**/paper/build/**"] },
  },
  preview: { port: site.port ?? 10376, strictPort: true, allowedHosts: true },
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 1500 },
});
