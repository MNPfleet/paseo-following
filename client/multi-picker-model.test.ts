import assert from "node:assert/strict";
import { test } from "node:test";
import { broadcastResults, toggleSelection } from "./multi-picker-model";

test("selection toggles on and off", () => {
  assert.deepEqual(toggleSelection([], "a1"), ["a1"]);
  assert.deepEqual(toggleSelection(["a1"], "a2"), ["a1", "a2"]);
  assert.deepEqual(toggleSelection(["a1", "a2"], "a1"), ["a2"]);
});

test("per-agent broadcast results map queued and failed compactly", () => {
  assert.deepEqual(
    broadcastResults(["a1", "a2", "a3"], {
      a1: { ok: true, error: null },
      a2: { ok: false, error: "offline" },
    }),
    [
      { agentId: "a1", label: "Queued", error: null },
      { agentId: "a2", label: "Failed", error: "offline" },
      { agentId: "a3", label: "Failed", error: "No result." },
    ],
  );
});
