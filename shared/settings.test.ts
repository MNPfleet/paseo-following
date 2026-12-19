import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isPinned,
  lastPickedFor,
  PickerSettingsSchema,
  withLastPicked,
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
