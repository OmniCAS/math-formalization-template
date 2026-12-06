// Hash routes: "#/n/fta?x=1" → { name: "n", arg: "fta", params }.
export function parseHash(hash) {
  const raw = hash.replace(/^#/, "") || "/";
  const separator = raw.indexOf("?");
  const path = separator < 0 ? raw : raw.slice(0, separator);
  const parts = path.split("/").filter(Boolean).map(part => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  return { name: parts[0] ?? "home", arg: parts[1] ?? null, params: new URLSearchParams(separator < 0 ? "" : raw.slice(separator + 1)) };
}

/** Changes the query of the current route without re-rendering the page. */
export function replaceParams(params) {
  const base = location.hash.split("?")[0] || "#/";
  const query = new URLSearchParams(params).toString();
  history.replaceState(null, "", `${location.pathname}${location.search}${base}${query ? `?${query}` : ""}`);
}
