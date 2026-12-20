import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldMountSheet, sheetTitle } from "./sheet-state";

test("a closed sheet renders nothing and an open one has a title", () => {
  assert.equal(shouldMountSheet(null), false);
  assert.equal(shouldMountSheet("quick"), true);
  assert.equal(shouldMountSheet("full"), true);
  assert.equal(sheetTitle("quick"), "Quick pick");
  assert.equal(sheetTitle("full"), "All agents");
});
