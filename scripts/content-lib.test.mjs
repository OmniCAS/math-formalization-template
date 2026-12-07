import assert from "node:assert/strict";
import test from "node:test";

import { englishRequiredPages, nodeLinkIds, pageSectionProblems, routeProblem } from "./lib/content-lib.mjs";

test("node links: [[id]] and [[id|text]] outside formulas only", () => {
  assert.deepEqual(nodeLinkIds("See [[gcd]] and [[ bezout | Bézout ]]."), ["gcd", "bezout"]);
  assert.deepEqual(nodeLinkIds("The ring \\(k[[t]]\\) of power series, and \\[ A[[x]] \\] too."), [], "[[…]] inside a formula is not a link");
  assert.deepEqual(nodeLinkIds("\\(k[[t]]\\) is local; see [[local-ring]]."), ["local-ring"]);
  assert.deepEqual(nodeLinkIds(null), []);
});

test("englishRequired: all, mainline, none, a list", () => {
  const pages = ["intro", "route", "dvd", "gcd", "fta"];
  const ctx = { pages, nodeIds: new Set(["dvd", "gcd", "fta", "bezout"]), goal: "fta", mainline: ["gcd", "fta"], known: new Set(pages) };
  const required = setting => [...englishRequiredPages(setting, ctx).required].sort();
  assert.deepEqual(required(undefined), [...pages].sort(), "default is all");
  assert.deepEqual(required("all"), [...pages].sort());
  assert.deepEqual(required("mainline"), ["fta", "gcd", "intro", "route"], "goal, main line and prose pages");
  assert.deepEqual(required("none"), []);
  assert.deepEqual(required(["dvd", "route", "bezout"]), ["dvd", "route"], "a listed node without a page requires nothing yet");
  assert.deepEqual(englishRequiredPages(["dvd"], ctx).problems, []);
  assert.equal(englishRequiredPages(["nope"], ctx).problems.length, 1);
  assert.equal(englishRequiredPages("some", ctx).problems.length, 1);
  assert.deepEqual(required("some"), [...pages].sort(), "an invalid value falls back to all");
});

test("a prose page of book.yaml without its file is a warning, and links to it are fine", () => {
  const files = new Set(["intro"]);
  assert.deepEqual(pageSectionProblems({ page: "intro", title: { zh: "导言" } }, files), []);
  assert.deepEqual(pageSectionProblems({ page: "later", title: { zh: "以后" } }, files).map(p => p.level), ["warning"]);
  assert.deepEqual(pageSectionProblems({ page: "later" }, files).map(p => p.level), ["warning", "error"]);
  assert.deepEqual(pageSectionProblems({ title: { zh: "?" } }, files).map(p => p.level), ["error"]);
  const ctx = { chapterIds: new Set(["ch"]), nodeIds: new Set(["gcd"]), pages: new Set(["intro", "later"]), paperIds: new Set(["src"]) };
  assert.equal(routeProblem("#/p/later", ctx), null);
  assert.equal(routeProblem("#/p/nowhere", ctx), "no page nowhere");
  assert.equal(routeProblem("#/n/gcd", ctx), null);
  assert.equal(routeProblem("#/dag?n=nope", ctx), "no node nope");
  assert.equal(routeProblem("#/book/ch", ctx), null);
  assert.equal(routeProblem("#/x", ctx), "unknown route");
});
