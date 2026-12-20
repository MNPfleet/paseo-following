import assert from "node:assert/strict";
import { test } from "node:test";
import { pressTierPill, selectTier } from "./following-tier-control";

test("the compact tier pill toggles the inline control", () => {
  let state = { open: false, tier: "here" as const };
  state = pressTierPill(state) as typeof state;
  assert.equal(state.open, true);
  state = pressTierPill(state) as typeof state;
  assert.equal(state.open, false);
});

test("selecting a tier updates it and collapses the control", () => {
  const open = { open: true, tier: "here" as const };
  assert.deepEqual(selectTier(open, "everywhere"), { open: false, tier: "everywhere" });
});
