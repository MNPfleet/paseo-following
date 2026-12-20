import assert from "node:assert/strict";
import { test } from "node:test";
import { followingRowLayout, pressTierPill } from "./following-tier-control";

test("the compact pill expands to Detailed and collapses back", () => {
  let expanded = false;
  expanded = pressTierPill(expanded);
  assert.equal(expanded, true);
  expanded = pressTierPill(expanded);
  assert.equal(expanded, false);
});

test("expansion is view-only and leaves the persisted setting alone", () => {
  const setting = "compact" as const;
  assert.equal(followingRowLayout(setting, true), "detailed");
  assert.equal(followingRowLayout(setting, false), "compact");
  assert.equal(setting, "compact");
});
