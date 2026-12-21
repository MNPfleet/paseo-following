import assert from "node:assert/strict";
import { test } from "node:test";
import { addTapReducer, INITIAL_ADD_TAP } from "./double-tap-add";

test("a single tap opens the sheet only after the double-tap window", () => {
  const first = addTapReducer(INITIAL_ADD_TAP, { type: "tap", at: 1000, pinned: false });
  assert.deepEqual(first.action, { kind: "none" });
  assert.equal(first.state.pendingAt, 1000);
  const early = addTapReducer(first.state, { type: "window-elapsed", at: 1100 });
  assert.deepEqual(early.action, { kind: "none" });
  const elapsed = addTapReducer(first.state, { type: "window-elapsed", at: 1280 });
  assert.deepEqual(elapsed.action, { kind: "open-sheet" });
  assert.equal(elapsed.state.pendingAt, null);
});

test("a second tap inside the window pins and suppresses the sheet", () => {
  let state = addTapReducer(INITIAL_ADD_TAP, { type: "tap", at: 1000, pinned: false }).state;
  const second = addTapReducer(state, { type: "tap", at: 1200, pinned: false });
  assert.deepEqual(second.action, { kind: "toggle-pin", pinned: true });
  assert.equal(second.state.feedback, "pinned");
  assert.equal(second.state.pendingAt, null);
  state = second.state;
  const elapsed = addTapReducer(state, { type: "window-elapsed", at: 1300 });
  assert.deepEqual(elapsed.action, { kind: "none" });
});

test("the double tap toggles pin off as well", () => {
  let state = addTapReducer(INITIAL_ADD_TAP, { type: "tap", at: 1000, pinned: true }).state;
  const second = addTapReducer(state, { type: "tap", at: 1100, pinned: true });
  assert.deepEqual(second.action, { kind: "toggle-pin", pinned: false });
  assert.equal(second.state.feedback, "unpinned");
});

test("feedback clears on its own", () => {
  const state = { pendingAt: null, feedback: "pinned" as const };
  assert.equal(addTapReducer(state, { type: "feedback-elapsed" }).state.feedback, null);
});
