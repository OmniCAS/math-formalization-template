// The dependency graph as plain data, shared by the site (src/) and the checks (scripts/).
// `deps` maps a node id to the ids it depends on directly. No imports: Node runs this file as is.

/** All ids reachable from `id` by `next` (not including `id`). */
export function reach(id, next) {
  const seen = new Set();
  const stack = [...next(id)];
  while (stack.length) {
    const current = stack.pop();
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...next(current));
  }
  seen.delete(id);
  return seen;
}

/** A dependency cycle as a list of ids [a, b, …, a], or null. */
export function findCycle(deps) {
  const state = new Map();
  const path = [];
  const visit = id => {
    state.set(id, 1);
    path.push(id);
    for (const dep of deps.get(id) ?? []) {
      if (!deps.has(dep)) continue;
      if (state.get(dep) === 1) return [...path.slice(path.indexOf(dep)), dep];
      if (!state.has(dep)) { const cycle = visit(dep); if (cycle) return cycle; }
    }
    path.pop();
    state.set(id, 2);
    return null;
  };
  for (const id of deps.keys()) if (!state.has(id)) { const cycle = visit(id); if (cycle) return cycle; }
  return null;
}

/**
 * The transitive reduction of an acyclic graph restricted to `ids`: the edges dep → id that are
 * not implied by a longer path inside `ids`. Returns a Map id → [deps kept].
 */
export function transitiveReduction(deps, ids = [...deps.keys()]) {
  const inside = new Set(ids);
  const direct = id => (deps.get(id) ?? []).filter(dep => inside.has(dep));
  const below = new Map(ids.map(id => [id, reach(id, direct)]));
  const result = new Map();
  for (const id of ids) {
    const mine = direct(id);
    result.set(id, mine.filter(dep => !mine.some(other => other !== dep && below.get(other).has(dep))));
  }
  return result;
}
