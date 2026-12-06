import assert from "node:assert/strict";
import test from "node:test";

import { findCycle, transitiveReduction } from "../src/graph-model.js";
import { parseAuxLabels } from "./lib/paper-lib.mjs";

test("aux labels: hyperref and plain forms, other labels skipped", () => {
  const aux = String.raw`\relax
\newlabel{thm:fta}{{1.1}{1}{Fundamental theorem of arithmetic}{theorem.1.1}{}}
\newlabel{lem:bezout}{{3.5}{2}{B\'ezout's identity}{theorem.3.5}{}}
\newlabel{eq:plain}{{(2)}{4}}
\newlabel{tocindent-1}{0pt}
\newlabel{tocindent0}{13.9941pt}
\@writefile{toc}{\contentsline {section}{\tocsection {}{1}{Introduction}}{1}{section.1}}`;
  assert.deepEqual(parseAuxLabels(aux), {
    "thm:fta": { page: 1, number: "1.1", anchor: "theorem.1.1" },
    "lem:bezout": { page: 2, number: "3.5", anchor: "theorem.3.5" },
    "eq:plain": { page: 4, number: "(2)" },
  });
});

test("transitive reduction keeps only edges not implied by longer paths", () => {
  const deps = new Map([["a", []], ["b", ["a"]], ["c", ["a", "b"]], ["d", ["a", "c", "b"]]]);
  assert.deepEqual(Object.fromEntries(transitiveReduction(deps)), { a: [], b: ["a"], c: ["b"], d: ["c"] });
  // Restricted to a subset, paths through hidden nodes do not count.
  assert.deepEqual(Object.fromEntries(transitiveReduction(deps, ["a", "c", "d"])), { a: [], c: ["a"], d: ["c"] });
});

test("cycles are found", () => {
  assert.equal(findCycle(new Map([["a", []], ["b", ["a"]]])), null);
  assert.deepEqual(findCycle(new Map([["a", ["c"]], ["b", ["a"]], ["c", ["b"]]])), ["a", "c", "b", "a"]);
});
