import assert from "node:assert/strict";
import { test } from "node:test";
import { lastPickedFor, PickerSettingsSchema, withLastPicked } from "./settings";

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
