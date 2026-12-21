import assert from "node:assert/strict";
import { test } from "node:test";
import { followingRowLayout } from "./following-tier-control";

test("expansion is view-only and leaves the persisted setting alone", () => {
  const setting = "compact" as const;
  assert.equal(followingRowLayout(setting, true), "detailed");
  assert.equal(followingRowLayout(setting, false), "compact");
  assert.equal(setting, "compact");
});
