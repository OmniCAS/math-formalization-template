import assert from "node:assert/strict";
import test from "node:test";

import { nodeLinkIds } from "./lib/content-lib.mjs";

test("node links: [[id]] and [[id|text]] outside formulas only", () => {
  assert.deepEqual(nodeLinkIds("See [[gcd]] and [[ bezout | Bézout ]]."), ["gcd", "bezout"]);
  assert.deepEqual(nodeLinkIds("The ring \\(k[[t]]\\) of power series, and \\[ A[[x]] \\] too."), [], "[[…]] inside a formula is not a link");
  assert.deepEqual(nodeLinkIds("\\(k[[t]]\\) is local; see [[local-ring]]."), ["local-ring"]);
  assert.deepEqual(nodeLinkIds(null), []);
});
