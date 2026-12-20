import assert from "node:assert/strict";
import { test } from "node:test";
import {
  followingRowLayout,
  pressTierPill,
  selectTier,
  type CompactTierState,
} from "./following-tier-control";

test("the compact pill expands to Detailed and collapses back", () => {
  let state: CompactTierState = { expanded: false, tier: "here" };
  assert.equal(followingRowLayout("compact", state.expanded), "compact");
  state = pressTierPill(state);
  assert.equal(state.expanded, true);
  assert.equal(followingRowLayout("compact", state.expanded), "detailed");
  state = pressTierPill(state);
  assert.equal(state.expanded, false);
  assert.equal(followingRowLayout("compact", state.expanded), "compact");
});

test("selecting a tier keeps the expanded row open", () => {
  const state = selectTier({ expanded: true, tier: "here" }, "everywhere");
  assert.deepEqual(state, { expanded: true, tier: "everywhere" });
});

test("expansion is view-only and leaves the persisted setting alone", () => {
  const setting = "compact" as const;
  assert.equal(followingRowLayout(setting, true), "detailed");
  assert.equal(followingRowLayout(setting, false), "compact");
  assert.equal(setting, "compact");
});
