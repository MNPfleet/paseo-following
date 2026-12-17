import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRouteArgs, TO_USAGE } from "./parse";

test("parses alias and message", () => {
  assert.deepEqual(parseRouteArgs("reviewer please look at PR 42"), {
    ok: true,
    alias: "reviewer",
    message: "please look at PR 42",
  });
});

test("strips leading @ and trims without flattening message lines", () => {
  assert.deepEqual(parseRouteArgs("  @Reviewer  line one\nline two  "), {
    ok: true,
    alias: "Reviewer",
    message: "line one\nline two",
  });
});

test("missing alias or message returns usage", () => {
  for (const raw of ["", "   ", "reviewer", "reviewer   ", "@"]) {
    const parsed = parseRouteArgs(raw);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) assert.equal(parsed.error, TO_USAGE);
  }
});
