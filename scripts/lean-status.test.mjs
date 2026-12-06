import assert from "node:assert/strict";
import test from "node:test";

import { buildExport, declarationStatus, nodeStatus, parseDeclarations, sorryLines } from "./lib/lean-status-lib.mjs";

const SOURCE = `/-
Module docstring mentioning sorry and theorem fake : True.
-/
import Foo

namespace A

/-- The first one. -/
@[simp]
theorem one (n : Nat) : n = n := by
  -- no sorry here, only in a comment
  rfl

namespace B

private noncomputable def two : Nat := 2

@[simp] lemma three : two = 2 := by
  sorry

end B

theorem _root_.Top.four : True := trivial

structure Point where
  x : Nat
  y : Nat

end A

section
theorem five : 1 = 1 := /- sorry -/ rfl
end
`;

test("declarations: namespaces, attributes, modifiers, _root_, sections", () => {
  const decls = parseDeclarations(SOURCE);
  assert.deepEqual(decls.map(d => [d.name, d.keyword]), [
    ["A.one", "theorem"], ["A.B.two", "def"], ["A.B.three", "lemma"], ["Top.four", "theorem"], ["A.Point", "structure"], ["five", "theorem"],
  ]);
  const one = decls[0];
  assert.equal(one.line, 10);
  assert.equal(one.doc, "The first one.");
  assert.equal(one.statement, "theorem one (n : Nat) : n = n");
  assert.equal(one.sorry, false, "sorry in a comment is not counted");
  assert.equal(decls[2].sorry, true);
  assert.equal(decls[2].statement, "lemma three : two = 2");
  assert.equal(decls[4].statement, "structure Point where\n  x : Nat\n  y : Nat");
  assert.equal(decls[5].sorry, false, "sorry in a block comment is not counted");
});

test("sorry lines skip comments", () => {
  assert.deepEqual(sorryLines(SOURCE), [{ line: 19 }]);
});

test("declaration status", () => {
  const challenge = { file: "Challenge/X.lean", keyword: "theorem", sorry: true };
  const solution = { file: "Solution/X.lean", keyword: "theorem", sorry: false };
  assert.equal(declarationStatus([]), "planned");
  assert.equal(declarationStatus([challenge]), "stated");
  assert.equal(declarationStatus([{ ...challenge, sorry: false }]), "stated", "a proof inside Challenge/ does not count");
  assert.equal(declarationStatus([{ file: "Demo/Ax.lean", keyword: "axiom", sorry: false }]), "stated");
  assert.equal(declarationStatus([{ file: "Demo/Defs.lean", keyword: "def", sorry: false }]), "proved");
  assert.equal(declarationStatus([challenge, solution]), "proved");
  assert.equal(declarationStatus([challenge, solution], { certified: true }), "certified");
  assert.equal(declarationStatus([challenge], { certified: true }), "stated");
});

test("node status: informal, library, planned, weakest theorem-like declaration", () => {
  const decls = {
    "X.def": { keyword: "def", status: "proved" },
    "X.good": { keyword: "theorem", status: "certified" },
    "X.open": { keyword: "theorem", status: "stated" },
  };
  assert.equal(nodeStatus({ formalize: false, lean: ["X.good"] }, decls), "informal");
  assert.equal(nodeStatus({ library: [{ name: "Nat.gcd" }] }, decls), "library");
  assert.equal(nodeStatus({}, decls), "planned");
  assert.equal(nodeStatus({ lean: ["X.missing"] }, decls), "planned");
  assert.equal(nodeStatus({ lean: ["X.def"] }, decls), "proved");
  assert.equal(nodeStatus({ lean: ["X.def", "X.good"] }, decls), "certified", "the definition does not weaken a certified theorem");
  assert.equal(nodeStatus({ lean: ["X.good", "X.open"] }, decls), "stated");
  assert.equal(nodeStatus({ lean: ["X.good", "X.missing"] }, decls), "planned");
});

test("export: a stale hash downgrades certified to proved", () => {
  const files = [
    { file: "Challenge/G.lean", source: "namespace D\ntheorem g : True := by\n  sorry\nend D\n" },
    { file: "Solution/G.lean", source: "namespace D\ntheorem g : True := trivial\nend D\n" },
  ];
  const configs = [{ id: "g", file: "comparator/g.json", config: { challenge_module: "Challenge.G", solution_module: "Solution.G", theorem_names: ["D.g"] } }];
  const results = { sourcesHash: "h1", checkedAt: "2026-12-06", sandbox: "passthrough", configs: { g: { ok: true, theorems: ["D.g"] } } };
  const nodes = [{ id: "g", lean: ["D.g"] }];
  const fresh = buildExport({ nodes, files, configs, results, hash: "h1", toolchain: "t", library: "D" });
  assert.equal(fresh.comparator.fresh, true);
  assert.equal(fresh.nodes.g.status, "certified");
  assert.equal(fresh.declarations["D.g"].config, "g");
  assert.equal(fresh.declarations["D.g"].statement, "theorem g : True");
  assert.deepEqual(fresh.sorries, [{ file: "Challenge/G.lean", line: 3 }]);
  const stale = buildExport({ nodes, files, configs, results, hash: "h2", toolchain: "t", library: "D" });
  assert.equal(stale.comparator.fresh, false);
  assert.equal(stale.nodes.g.status, "proved");
  const failed = buildExport({ nodes, files, configs, results: { ...results, configs: { g: { ok: false } } }, hash: "h1", toolchain: "t", library: "D" });
  assert.equal(failed.nodes.g.status, "proved");
});
