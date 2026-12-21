import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applySettingsDataAction,
  FOLLOWING_TIERS,
  followingTierFor,
  parseQuickReplies,
  isPinned,
  lastPickedFor,
  lastSeenReplyFor,
  openAgentIdsFor,
  PickerSettingsSchema,
  withFollowingTier,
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
  const main = withFollowingTier(here, "w1", "main");
  assert.equal(followingTierFor(main, "w1"), "main");
  assert.equal(followingTierFor(PickerSettingsSchema.parse(JSON.parse(JSON.stringify(main))), "w1"), "main");
});

test("prefill on card open defaults off and stays configurable", () => {
  assert.equal(PickerSettingsSchema.parse({}).prefillOnCardOpen, false);
  assert.equal(PickerSettingsSchema.parse({ prefillOnCardOpen: true }).prefillOnCardOpen, true);
});

test("every setting has a default and round-trips through zod", () => {
  const defaults = PickerSettingsSchema.parse({});
  assert.equal(defaults.defaultFollowingTier, "here");
  assert.equal(defaults.includeClosedInPickers, false);
  assert.equal(defaults.suggestedAgentCount, 3);
  assert.equal(defaults.includeBackgroundAgents, true);
  assert.equal(defaults.speechLengthScale, 1);
  assert.deepEqual(defaults.quickReplyPresets, ["Continue", "Status?"]);
  assert.equal(defaults.prefillOnCardOpen, false);

  const custom = PickerSettingsSchema.parse({
    defaultFollowingTier: "everywhere",
    includeClosedInPickers: true,
    suggestedAgentCount: 5,
    includeBackgroundAgents: false,
    speechLengthScale: 1.5,
    quickReplyPresets: ["More", "Explain"],
    speechVoice: "en_US-amy-medium",
  });
  assert.equal(custom.defaultFollowingTier, "everywhere");
  assert.equal(custom.includeClosedInPickers, true);
  assert.equal(custom.suggestedAgentCount, 5);
  assert.equal(custom.includeBackgroundAgents, false);
  assert.equal(custom.speechLengthScale, 1.5);
  assert.deepEqual(custom.quickReplyPresets, ["More", "Explain"]);
  assert.equal(custom.speechVoice, "en_US-amy-medium");
});

test("the default tier is used until a workspace overrides it", () => {
  const values = PickerSettingsSchema.parse({ defaultFollowingTier: "everywhere" });
  assert.equal(followingTierFor(values, "w1"), "everywhere");
  assert.equal(followingTierFor(withFollowingTier(values, "w1", "here"), "w1"), "here");
  assert.equal(followingTierFor(withFollowingTier(values, "w1", "here"), "w2"), "everywhere");
});

test("quick replies parse, trim, dedupe, and cap at six", () => {
  assert.deepEqual(parseQuickReplies(" Continue, Status?\nContinue ,, "), [
    "Continue",
    "Status?",
  ]);
  assert.deepEqual(parseQuickReplies("a,b,c,d,e,f,g"), ["a", "b", "c", "d", "e", "f"]);
  assert.deepEqual(parseQuickReplies("   "), []);
});

test("data actions clear only their own data and reset restores defaults", () => {
  const values = PickerSettingsSchema.parse({
    lastPickedByWorkspace: { w1: "a1" },
    lastSeenReplyByAgent: { a1: "2026-01-01T00:00:00Z" },
    pinnedAgentIds: ["a1"],
    speechVoice: "en_US-amy-medium",
  });
  assert.deepEqual(applySettingsDataAction(values, "clear-picker-recents").lastPickedByWorkspace, {});
  assert.deepEqual(applySettingsDataAction(values, "clear-last-seen").lastSeenReplyByAgent, {});
  assert.deepEqual(applySettingsDataAction(values, "clear-pins").pinnedAgentIds, []);
  assert.deepEqual(applySettingsDataAction(values, "reset-all"), PickerSettingsSchema.parse({}));
});

test("the Following control is ordered Here, Main, Everywhere", () => {
  assert.deepEqual([...FOLLOWING_TIERS], ["here", "main", "everywhere"]);
});

test("Following row style defaults to Compact and round-trips all four styles", () => {
  assert.equal(PickerSettingsSchema.parse({}).followingRowStyle, "compact");
  for (const style of ["compact", "detailed", "ultra", "live"] as const) {
    assert.equal(
      PickerSettingsSchema.parse(JSON.parse(JSON.stringify({ followingRowStyle: style })))
        .followingRowStyle,
      style,
    );
  }
});

test("open agent chip defaults to Hidden and round-trips Filled", () => {
  assert.equal(PickerSettingsSchema.parse({}).openAgentChipStyle, "hidden");
  assert.equal(
    PickerSettingsSchema.parse(JSON.parse(JSON.stringify({ openAgentChipStyle: "filled" })))
      .openAgentChipStyle,
    "filled",
  );
});
