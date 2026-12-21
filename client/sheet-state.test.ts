import assert from "node:assert/strict";
import { test } from "node:test";
import { SEND_SHEET_TITLE, shouldMountSheet } from "./sheet-state";

test("a closed sheet renders nothing and the open sheet has one title", () => {
  assert.equal(shouldMountSheet(false), false);
  assert.equal(shouldMountSheet(true), true);
  assert.equal(SEND_SHEET_TITLE, "Send to");
});
