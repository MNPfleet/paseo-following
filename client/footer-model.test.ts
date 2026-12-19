import assert from "node:assert/strict";
import { test } from "node:test";
import type { AliasAgent } from "../shared/resolve";
import {
  mapAgentStatus,
  resolveFollowedAgents,
  tailMessages,
  timelineEntryFromEvent,
  timelineEventAction,
} from "./footer-model";

function agent(id: string): AliasAgent {
  return { id, title: id, labels: {}, status: "idle", archivedAt: null };
}

test("followed agents are explicit, deduplicated, and capped with an overflow summary", () => {
  const agents = ["a1", "a2", "a3", "a4", "a5", "a6", "a7"].map(agent);
  const result = resolveFollowedAgents({
    roomParticipantIds: ["a1", "a2", "a3"],
    pinnedAgentIds: ["a2", "a4", "a5", "a6", "a7"],
    agents,
  });
  assert.deepEqual(result.followed.map((entry) => entry.id), ["a1", "a2", "a3", "a4", "a5"]);
  assert.equal(result.overflow, 2);

  const small = resolveFollowedAgents({
    roomParticipantIds: [],
    pinnedAgentIds: ["missing"],
    agents,
  });
  assert.deepEqual(small, { followed: [], overflow: 0 });
});

test("live agent status maps to running, finished, or needs attention", () => {
  assert.deepEqual(mapAgentStatus({ status: "running" }), { label: "Running", tone: "active" });
  assert.deepEqual(mapAgentStatus({ status: "idle" }), { label: "Finished", tone: "success" });
  assert.deepEqual(mapAgentStatus({ status: "idle", requiresAttention: true }), {
    label: "Needs attention",
    tone: "warning",
  });
  assert.equal(mapAgentStatus({ status: "closed" }).label, "Unreachable");
  assert.equal(mapAgentStatus(null).label, "Unknown");
});

test("tail formatting keeps only the last messages, oldest first", () => {
  const entries = [
    { timestamp: "2026-01-01T00:00:01.000Z", item: { type: "user_message", text: "one" } },
    { timestamp: "2026-01-01T00:00:02.000Z", item: { type: "assistant_message", text: "two" } },
    { timestamp: "2026-01-01T00:00:03.000Z", item: { type: "assistant_message", text: "three" } },
  ];
  assert.deepEqual(tailMessages(entries, 2, "Ellis").map((message) => message.text), ["two", "three"]);
  assert.deepEqual(tailMessages(entries, 0), []);
});

test("reconnect and replacement events refetch; ordinary timeline events append", () => {
  assert.equal(timelineEventAction({ event: { type: "subscription_restored" } }), "refetch");
  assert.equal(timelineEventAction({ event: { type: "replacement" } }), "refetch");
  assert.equal(timelineEventAction({ event: { type: "rewind" } }), "refetch");
  assert.equal(timelineEventAction({ event: { type: "timeline" } }), "append");
  assert.equal(timelineEventAction({ event: { type: "error" } }), "ignore");

  const entry = timelineEntryFromEvent(
    { event: { type: "timeline", item: { type: "assistant_message", text: "live" } } },
    "2026-01-01T00:00:00.000Z",
  );
  assert.deepEqual(entry, {
    timestamp: "2026-01-01T00:00:00.000Z",
    item: { type: "assistant_message", text: "live" },
  });
  assert.equal(timelineEntryFromEvent({ event: { type: "replacement" } }, "now"), null);
});
