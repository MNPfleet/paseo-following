import assert from "node:assert/strict";
import { test } from "node:test";
import {
  agentTapReducer,
  INITIAL_AGENT_TAP,
  isTapSuppressed,
  suppressTarget,
} from "./agent-tap";

test("a single tap opens the card immediately and the window only clears it", () => {
  const first = agentTapReducer(INITIAL_AGENT_TAP, { type: "tap", agentId: "a1", at: 1000 });
  assert.deepEqual(first.actions, [{ kind: "open-card", agentId: "a1" }]);
  assert.equal(first.state.pendingAgentId, "a1");
  assert.deepEqual(
    agentTapReducer(first.state, { type: "window-elapsed", at: 1200 }).actions,
    [],
  );
  assert.deepEqual(
    agentTapReducer(first.state, { type: "window-elapsed", at: 1280 }).actions,
    [],
  );
});

test("a double tap opens the session only, leaving the card open", () => {
  const state = agentTapReducer(INITIAL_AGENT_TAP, { type: "tap", agentId: "a1", at: 1000 }).state;
  const second = agentTapReducer(state, { type: "tap", agentId: "a1", at: 1200 });
  assert.deepEqual(second.actions, [{ kind: "open-session", agentId: "a1" }]);
  assert.deepEqual(second.state, INITIAL_AGENT_TAP);
});

test("a long press adds a second card without waiting on the window", () => {
  const state = agentTapReducer(INITIAL_AGENT_TAP, { type: "tap", agentId: "a1", at: 1000 }).state;
  assert.deepEqual(agentTapReducer(state, { type: "long-press", agentId: "a2" }).actions, [
    { kind: "add-card", agentId: "a2" },
  ]);
});

test("a tap after the window opens the next card optimistically", () => {
  const state = agentTapReducer(INITIAL_AGENT_TAP, { type: "tap", agentId: "a1", at: 1000 }).state;
  const next = agentTapReducer(state, { type: "tap", agentId: "a2", at: 1400 });
  assert.deepEqual(next.actions, [{ kind: "open-card", agentId: "a2" }]);
  assert.equal(next.state.pendingAgentId, "a2");
});

test("long-press suppression is per target and expires", () => {
  const now = 1000;
  const suppressed = suppressTarget({}, "a1", now);
  assert.equal(isTapSuppressed(suppressed, "a1", now + 100), true);
  assert.equal(isTapSuppressed(suppressed, "a2", now + 100), false);
  assert.equal(isTapSuppressed(suppressed, "a1", now + 300), false);
});
