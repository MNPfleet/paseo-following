import assert from "node:assert/strict";
import { test } from "node:test";
import { agentTapReducer, INITIAL_AGENT_TAP } from "./agent-tap";

test("a single tap opens the card only after the window", () => {
  const first = agentTapReducer(INITIAL_AGENT_TAP, { type: "tap", agentId: "a1", at: 1000 });
  assert.deepEqual(first.actions, []);
  assert.equal(first.state.pendingAgentId, "a1");
  assert.deepEqual(
    agentTapReducer(first.state, { type: "window-elapsed", at: 1200 }).actions,
    [],
  );
  assert.deepEqual(
    agentTapReducer(first.state, { type: "window-elapsed", at: 1280 }).actions,
    [{ kind: "open-card", agentId: "a1" }],
  );
});

test("a double tap opens the session and cancels the card", () => {
  let state = agentTapReducer(INITIAL_AGENT_TAP, { type: "tap", agentId: "a1", at: 1000 }).state;
  const second = agentTapReducer(state, { type: "tap", agentId: "a1", at: 1200 });
  assert.deepEqual(second.actions, [{ kind: "open-session", agentId: "a1" }]);
  assert.deepEqual(second.state, INITIAL_AGENT_TAP);
  state = second.state;
  assert.deepEqual(agentTapReducer(state, { type: "window-elapsed", at: 1300 }).actions, []);
});

test("a long press adds a second card and clears a pending tap", () => {
  const state = agentTapReducer(INITIAL_AGENT_TAP, { type: "tap", agentId: "a1", at: 1000 }).state;
  assert.deepEqual(agentTapReducer(state, { type: "long-press", agentId: "a2" }).actions, [
    { kind: "open-card", agentId: "a1" },
    { kind: "add-card", agentId: "a2" },
  ]);
});

test("a tap after the window opens the first card and starts a new pending one", () => {
  const state = agentTapReducer(INITIAL_AGENT_TAP, { type: "tap", agentId: "a1", at: 1000 }).state;
  const next = agentTapReducer(state, { type: "tap", agentId: "a2", at: 1400 });
  assert.deepEqual(next.actions, [{ kind: "open-card", agentId: "a1" }]);
  assert.equal(next.state.pendingAgentId, "a2");
});
