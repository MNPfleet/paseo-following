import assert from "node:assert/strict";
import { test } from "node:test";
import type { AliasAgent } from "../shared/resolve";
import {
  buildFooterChips,
  closeExpandedCard,
  footerPickerOptions,
  hasUnreadReply,
  latestAgentReplyTimestamp,
  mapAgentStatus,
  pressChip,
  pressFooterToggle,
  resolveFollowedAgents,
  tailMessages,
  visibleFooterChips,
  type FooterToggleState,
  timelineEntryFromEvent,
  timelineEventAction,
} from "./footer-model";

function agent(
  id: string,
  overrides: Partial<AliasAgent> = {},
): AliasAgent {
  return { id, title: id, labels: {}, status: "idle", archivedAt: null, ...overrides };
}

test("followed agents are pins plus children, deduplicated and capped", () => {
  const agents = [
    agent("a1", { parentAgentId: "me", lastUserMessageAt: "2026-01-01T00:00:00Z" }),
    agent("a2", { parentAgentId: "me", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
    agent("a3", { parentAgentId: "someone-else" }),
    agent("a4"),
    agent("a5"),
    agent("a6"),
    agent("a7"),
  ];
  const result = resolveFollowedAgents({
    currentAgentId: "me",
    pinnedAgentIds: ["a4", "a2", "a5", "a6"],
    agents,
  });
  assert.deepEqual(result.followed.map((entry) => entry.id), ["a4", "a2", "a5", "a6", "a1"]);
  assert.equal(result.overflow, 0);

  const capped = resolveFollowedAgents({
    currentAgentId: "me",
    pinnedAgentIds: ["a4", "a5", "a6", "a7"],
    agents,
  });
  assert.deepEqual(capped.followed.map((entry) => entry.id), ["a4", "a5", "a6", "a7", "a2"]);
  assert.equal(capped.overflow, 1);

  const missing = resolveFollowedAgents({ currentAgentId: "me", pinnedAgentIds: ["missing"], agents });
  assert.deepEqual(missing.followed.map((entry) => entry.id), ["a2", "a1"]);
});

test("the footer picker reuses the picker model and hides followed agents", () => {
  const agents = [
    agent("a1", { title: "Ellis", workspaceId: "w1", workspaceName: "Alpha" }),
    agent("a2", { title: "Ellis Helper", workspaceId: "w2", workspaceName: "Beta" }),
    agent("a3", { title: "Builder", workspaceId: "w1", workspaceName: "Alpha" }),
  ];
  assert.deepEqual(
    footerPickerOptions(agents, "", ["a1"]).map((group) => group.primary.agentId),
    ["a3", "a2"],
  );
  assert.deepEqual(
    footerPickerOptions(agents, "ellis", []).map((group) => group.primary.agentId),
    ["a1", "a2"],
  );
});

test("live agent status maps to running, finished, or needs attention", () => {
  assert.deepEqual(mapAgentStatus({ status: "running" }), { label: "Running", tone: "active" });
  assert.deepEqual(mapAgentStatus({ status: "idle" }), { label: "Finished", tone: "success" });
  assert.deepEqual(mapAgentStatus({ status: "idle", requiresAttention: true }), {
    label: "Needs attention",
    tone: "danger",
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

test("compact chips keep followed order, cap with overflow, and carry status", () => {
  const followed = [
    agent("a1", { title: "Ellis", status: "running" }),
    agent("a2", { title: "Builder", status: "idle", requiresAttention: true }),
    ...["a3", "a4", "a5", "a6", "a7"].map((id) => agent(id)),
  ];
  const result = buildFooterChips(followed, 6);
  assert.deepEqual(result.chips.map((chip) => chip.agentId), [
    "a1",
    "a2",
    "a3",
    "a4",
    "a5",
    "a6",
  ]);
  assert.equal(result.overflow, 1);
  assert.equal(result.chips[0].initial, "E");
  assert.equal(result.chips[0].tone, "active");
  assert.equal(result.chips[1].attention, true);
  assert.equal(result.chips[1].tone, "danger");
});

test("unread replies are detected from timeline items and last-seen markers", () => {
  const entries = [
    { timestamp: "2026-01-01T00:00:00.000Z", item: { type: "user_message", text: "question" } },
    { timestamp: "2026-01-01T00:01:00.000Z", item: { type: "assistant_message", text: "first" } },
    { timestamp: "2026-01-01T00:02:00.000Z", item: { type: "assistant_message", text: "latest" } },
  ];
  assert.equal(latestAgentReplyTimestamp(entries), "2026-01-01T00:02:00.000Z");
  assert.equal(hasUnreadReply(entries, null), true);
  assert.equal(hasUnreadReply(entries, "2026-01-01T00:01:00.000Z"), true);
  assert.equal(hasUnreadReply(entries, "2026-01-01T00:02:00.000Z"), false);
  assert.equal(hasUnreadReply(entries, "2026-01-02T00:00:00.000Z"), false);
  assert.equal(hasUnreadReply([], null), false);
});

test("reply and attention states combine on one chip", () => {
  const { chips } = buildFooterChips(
    [agent("a1", { requiresAttention: true, status: "idle" })],
    6,
    { a1: true },
  );
  assert.equal(chips[0].attention, true);
  assert.equal(chips[0].unread, true);
  assert.equal(chips[0].tone, "danger");
});

test("chip/card toggle state machine is two-way and single-card", () => {
  let state: FooterToggleState = { mode: "compact", expandedAgentId: null };
  state = pressChip(state, "a1");
  assert.equal(state.expandedAgentId, "a1");
  state = pressChip(state, "a2");
  assert.equal(state.expandedAgentId, "a2");
  state = pressChip(state, "a2");
  assert.equal(state.expandedAgentId, null);
});

test("footer toggle and inline card never fight each other", () => {
  let state: FooterToggleState = { mode: "compact", expandedAgentId: null };
  state = pressChip(state, "a1");
  state = pressFooterToggle(state);
  assert.deepEqual(state, { mode: "full", expandedAgentId: null });
  state = pressFooterToggle(state);
  assert.deepEqual(state, { mode: "compact", expandedAgentId: null });

  state = pressChip(state, "a1");
  assert.deepEqual(closeExpandedCard(state), { mode: "compact", expandedAgentId: null });
  assert.deepEqual(pressChip({ mode: "full", expandedAgentId: null }, "a1"), {
    mode: "full",
    expandedAgentId: null,
  });
});

test("the open agent's chip hides while its card is open and returns on close", () => {
  const { chips } = buildFooterChips([agent("a1"), agent("a2"), agent("a3")]);
  let state: FooterToggleState = { mode: "compact", expandedAgentId: null };
  assert.deepEqual(visibleFooterChips(chips, state.expandedAgentId).map((c) => c.agentId), [
    "a1",
    "a2",
    "a3",
  ]);

  state = pressChip(state, "a2");
  assert.deepEqual(visibleFooterChips(chips, state.expandedAgentId).map((c) => c.agentId), [
    "a1",
    "a3",
  ]);

  state = pressChip(state, "a3");
  assert.deepEqual(visibleFooterChips(chips, state.expandedAgentId).map((c) => c.agentId), [
    "a1",
    "a2",
  ]);

  state = pressChip(state, "a3");
  assert.equal(state.expandedAgentId, null);
  assert.equal(visibleFooterChips(chips, state.expandedAgentId).length, 3);

  state = pressChip(state, "a1");
  state = closeExpandedCard(state);
  assert.deepEqual(visibleFooterChips(chips, state.expandedAgentId).map((c) => c.agentId), [
    "a1",
    "a2",
    "a3",
  ]);
});
