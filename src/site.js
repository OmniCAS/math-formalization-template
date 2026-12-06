// site.yaml, and the commit the GitHub source links point at (set by vite.config.js).
import yaml from "js-yaml";

import siteSource from "../site.yaml?raw";

export const site = yaml.load(siteSource);
// eslint-disable-next-line no-undef
export const COMMIT = typeof __COMMIT__ === "string" && __COMMIT__ ? __COMMIT__ : site.branch ?? "main";
export const LEAN_DIR = site.lean?.dir ?? "lean";

/** The GitHub page of a file of the repository (`path` from the repository root). */
export function githubUrl(path, line) {
  return `https://github.com/${site.repository}/blob/${COMMIT}/${path}${line ? `#L${line}` : ""}`;
}
