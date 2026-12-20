import assert from "node:assert/strict";
import { test } from "node:test";
import {
  followingTierFor,
  footerCompactFor,
  isPinned,
  lastPickedFor,
  lastSeenReplyFor,
  openAgentIdsFor,
  PickerSettingsSchema,
  withFollowingTier,
  withFooterCompact,
  withLastPicked,
  withLastSeenReply,
  withOpenAgentIds,
  withPinned,
} from "./settings";

test("recents persist per workspace and leave other workspaces alone", () => {
  const empty = PickerSettingsSchema.parse({});
  assert.equal(lastPickedFor(empty, "w1"), null);

  const first = withLastPicked(empty, "w1", "a1");
  assert.equal(lastPickedFor(first, "w1"), "a1");
  assert.equal(lastPickedFor(first, "w2"), null);

  const second = withLastPicked(first, "w2", "b2");
  const third = withLastPicked(second, "w1", "a9");
  assert.equal(lastPickedFor(third, "w1"), "a9");
  assert.equal(lastPickedFor(third, "w2"), "b2");
  assert.deepEqual(third.lastPickedByWorkspace, { w1: "a9", w2: "b2" });
});

test("pinned agents persist without disturbing picker recents", () => {
  const base = withLastPicked(PickerSettingsSchema.parse({}), "w1", "a1");
  assert.equal(isPinned(base, "a2"), false);
  const pinned = withPinned(base, "a2", true);
  assert.equal(isPinned(pinned, "a2"), true);
  assert.equal(lastPickedFor(pinned, "w1"), "a1");
  const again = withPinned(pinned, "a2", true);
  assert.deepEqual(again.pinnedAgentIds, ["a2"]);
  const unpinned = withPinned(again, "a2", false);
  assert.equal(isPinned(unpinned, "a2"), false);
});

test("footer compact state persists per workspace and defaults to compact", () => {
  const empty = PickerSettingsSchema.parse({});
  assert.equal(footerCompactFor(empty, "w1"), true);

  const expanded = withFooterCompact(empty, "w1", false);
  assert.equal(footerCompactFor(expanded, "w1"), false);
  assert.equal(footerCompactFor(expanded, "w2"), true);

  const collapsedAgain = withFooterCompact(expanded, "w1", true);
  assert.equal(footerCompactFor(collapsedAgain, "w1"), true);
  assert.deepEqual(collapsedAgain.footerCompactByWorkspace, { w1: true });
});

test("last-seen reply markers persist per agent", () => {
  const empty = PickerSettingsSchema.parse({});
  assert.equal(lastSeenReplyFor(empty, "a1"), null);
  const marked = withLastSeenReply(empty, "a1", "2026-01-01T00:00:00.000Z");
  assert.equal(lastSeenReplyFor(marked, "a1"), "2026-01-01T00:00:00.000Z");
  assert.equal(lastSeenReplyFor(marked, "a2"), null);
  const roundTrip = PickerSettingsSchema.parse(JSON.parse(JSON.stringify(marked)));
  assert.deepEqual(roundTrip, marked);
});

test("open footer cards persist per workspace", () => {
  const empty = PickerSettingsSchema.parse({});
  assert.deepEqual(openAgentIdsFor(empty, "w1"), []);
  const opened = withOpenAgentIds(empty, "w1", ["a1", "a2"]);
  assert.deepEqual(openAgentIdsFor(opened, "w1"), ["a1", "a2"]);
  assert.deepEqual(openAgentIdsFor(opened, "w2"), []);
  const closed = withOpenAgentIds(opened, "w1", ["a2"]);
  assert.deepEqual(openAgentIdsFor(closed, "w1"), ["a2"]);
  assert.deepEqual(PickerSettingsSchema.parse(JSON.parse(JSON.stringify(closed))), closed);
});

test("the Here/Everywhere tier persists per workspace and defaults to Here", () => {
  const empty = PickerSettingsSchema.parse({});
  assert.equal(followingTierFor(empty, "w1"), "here");
  const everywhere = withFollowingTier(empty, "w1", "everywhere");
  assert.equal(followingTierFor(everywhere, "w1"), "everywhere");
  assert.equal(followingTierFor(everywhere, "w2"), "here");
  const here = withFollowingTier(everywhere, "w1", "here");
  assert.equal(followingTierFor(here, "w1"), "here");
});
