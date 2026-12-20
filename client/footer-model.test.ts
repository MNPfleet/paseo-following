import assert from "node:assert/strict";
import { test } from "node:test";
import type { AliasAgent } from "../shared/resolve";
import { openAgentIdsFor, PickerSettingsSchema, withOpenAgentIds } from "../shared/settings";
import { agent } from "../test/agents";
import {
  agentInitials,
  avatarRingFor,
  chipDotTone,
  filterFollowedByTier,
  fullViewMessage,
  closeExpandedCard,
  footerPickerOptions,
  hasUnreadReply,
  latestAgentReplyTimestamp,
  longPressChip,
  mapAgentStatus,
  compactChipWindow,
  visibleFollowingAgents,
  ringToneForAgent,
  tierControlOptions,
  timelineMessages,
  mapAgentStatusPill,
  pressChip,
  resolveFollowedAgents,
  tailMessages,
  type FooterToggleState,
  timelineEntryFromEvent,
  timelineEventAction,
} from "./footer-model";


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
    footerPickerOptions(agents, "", ["a1"], "w1").map((group) => group.primary.id),
    ["a3", "a2"],
  );
  assert.deepEqual(
    footerPickerOptions(agents, "ellis", [], "w1").map((group) => group.primary.id),
    ["a1", "a2"],
  );
});

test("live agent status maps to running, finished, or needs attention", () => {
  assert.deepEqual(mapAgentStatus({ status: "running" }), { label: "Running", tone: "active" });
  assert.deepEqual(mapAgentStatus({ status: "idle" }), { label: "Idle", tone: "success" });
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

test("attention and unseen replies stay independent signals", () => {
  assert.equal(mapAgentStatus({ requiresAttention: true, status: "idle" }).label, "Needs attention");
  assert.equal(
    hasUnreadReply(
      [{ timestamp: "2026-01-01T00:00:00.000Z", item: { type: "assistant_message", text: "hi" } }],
      null,
    ),
    true,
  );
});

test("a tap is single-card, a long-press adds up to two, and a third is ignored", () => {
  let state: FooterToggleState = { expandedAgentIds: [] };

  state = pressChip(state, "a1");
  assert.deepEqual(state.expandedAgentIds, ["a1"]);
  state = pressChip(state, "a2");
  assert.deepEqual(state.expandedAgentIds, ["a2"]);

  state = longPressChip(state, "a1");
  assert.deepEqual(state.expandedAgentIds, ["a2", "a1"]);
  state = longPressChip(state, "a3");
  assert.deepEqual(state.expandedAgentIds, ["a2", "a1"]);

  state = closeExpandedCard(state, "a2");
  assert.deepEqual(state.expandedAgentIds, ["a1"]);

  const values = withOpenAgentIds(PickerSettingsSchema.parse({}), "w1", state.expandedAgentIds);
  assert.deepEqual(openAgentIdsFor(values, "w1"), ["a1"]);

  let empty: FooterToggleState = { expandedAgentIds: [] };
  empty = longPressChip(empty, "a9");
  assert.deepEqual(empty.expandedAgentIds, ["a9"]);
});

test("the current agent never follows itself, even when pinned or listed as a child", () => {
  const agents = [
    agent("me", { parentAgentId: "me", lastUserMessageAt: "2026-01-03T00:00:00Z" }),
    agent("child", { parentAgentId: "me", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
    agent("pinned"),
    agent("outsider", { parentAgentId: "someone-else" }),
  ];
  const result = resolveFollowedAgents({
    currentAgentId: "me",
    pinnedAgentIds: ["me", "pinned", "pinned"],
    agents,
  });
  assert.deepEqual(result.followed.map((entry) => entry.id), ["pinned", "child"]);
  assert.equal(result.overflow, 0);
});

test("system lines are labelled System, not the agent", () => {
  const messages = tailMessages(
    [{ timestamp: "2026-01-01T00:00:00.000Z", item: { type: "error", message: "boom" } }],
    2,
    "Ellis",
  );
  assert.equal(messages[0].speaker, "System");
});

test("the header pill maps each live status honestly", () => {
  assert.deepEqual(mapAgentStatusPill({ status: "running" }), {
    label: "Working",
    tone: "accent",
    icon: "LoaderCircle",
  });
  assert.deepEqual(mapAgentStatusPill({ status: "idle" }), {
    label: "Idle",
    tone: "success",
    icon: "Check",
  });
  assert.deepEqual(mapAgentStatusPill({ status: "idle", requiresAttention: true }), {
    label: "Needs attention",
    tone: "warning",
    icon: "AlertTriangle",
  });
  assert.equal(mapAgentStatusPill({ status: "error" }).tone, "danger");
  assert.equal(mapAgentStatusPill({ status: "closed" }).label, "Unreachable");
  assert.equal(mapAgentStatusPill(null).label, "Unknown");
});

test("Here, Main, and Everywhere filter the followed agents", () => {
  const followed = [
    agent("a1", { workspaceId: "w1" }),
    agent("a2", { workspaceId: "w2" }),
  ];
  assert.deepEqual(filterFollowedByTier(followed, "w1", "here", ["a2"]).map((a) => a.id), ["a1"]);
  assert.deepEqual(filterFollowedByTier(followed, "w1", "main", ["a2"]).map((a) => a.id), ["a2"]);
  assert.deepEqual(filterFollowedByTier(followed, "w1", "main", ["a1", "a2"]).map((a) => a.id), [
    "a1",
    "a2",
  ]);
  assert.deepEqual(filterFollowedByTier(followed, "w1", "everywhere", ["a2"]).map((a) => a.id), [
    "a1",
    "a2",
  ]);
});

test("another workspace's avatar is dashed in Main and Everywhere", () => {
  const here = agent("a1", { workspaceId: "w1" });
  const there = agent("a2", { workspaceId: "w2" });
  assert.equal(avatarRingFor(here, "w1", "here"), "solid");
  assert.equal(avatarRingFor(there, "w1", "here"), "solid");
  assert.equal(avatarRingFor(here, "w1", "main"), "solid");
  assert.equal(avatarRingFor(there, "w1", "main"), "dashed");
  assert.equal(avatarRingFor(there, "w1", "everywhere"), "dashed");
});

test("chip initials and dot tones", () => {
  assert.equal(agentInitials("Ellis"), "EL");
  assert.equal(agentInitials("Ellis the Reviewer"), "ET");
  assert.equal(agentInitials("  "), "?");
  assert.equal(chipDotTone({ status: "idle", requiresAttention: true }), "attention");
  assert.equal(chipDotTone({ status: "running" }), "working");
  assert.equal(chipDotTone({ status: "idle" }), "idle");
  assert.equal(chipDotTone({ status: "closed" }), "idle");
  assert.equal(chipDotTone({ status: "error" }), "error");
});

test("streaming assistant fragments merge by stable message id in daemon order", () => {
  const messages = timelineMessages(
    [
      { timestamp: "2026-01-01T00:00:01.000Z", seqStart: 1, item: { type: "assistant_message", text: "Hello ", messageId: "m1" } },
      { timestamp: "2026-01-01T00:00:02.000Z", seqStart: 2, item: { type: "assistant_message", text: "world", messageId: "m1" } },
      { timestamp: "2026-01-01T00:00:03.000Z", seqStart: 3, item: { type: "assistant_message", text: "next", messageId: "m2" } },
    ],
    "Ellis",
  );
  assert.deepEqual(messages.map((message) => [message.id, message.text]), [
    ["m1", "Hello world"],
    ["m2", "next"],
  ]);
});

test("Full shows one message: the reply after my last message, or the latest", () => {
  const messages = [
    { id: "u1", role: "captain" as const, speaker: "Captain", text: "first ask", timestamp: "1" },
    { id: "a1", role: "agent" as const, speaker: "Ellis", text: "first reply", timestamp: "2" },
    { id: "u2", role: "captain" as const, speaker: "Captain", text: "second ask", timestamp: "3" },
    { id: "a2", role: "agent" as const, speaker: "Ellis", text: "second reply", timestamp: "4" },
    { id: "a3", role: "agent" as const, speaker: "Ellis", text: "follow-up", timestamp: "5" },
    { id: "u3", role: "captain" as const, speaker: "Captain", text: "third ask", timestamp: "6" },
  ];
  assert.equal(fullViewMessage(messages, "reply-to-last"), null);
  assert.equal(fullViewMessage(messages, "latest")?.id, "a3");
  const withReply = [...messages, { id: "a4", role: "agent" as const, speaker: "Ellis", text: "third reply", timestamp: "7" }];
  assert.equal(fullViewMessage(withReply, "reply-to-last")?.id, "a4");
  assert.equal(fullViewMessage([messages[1], messages[3]], "reply-to-last")?.id, "a2");
});

test("compact ring tones follow status, with closed muted", () => {
  assert.equal(ringToneForAgent({ status: "idle" }), "success");
  assert.equal(ringToneForAgent({ status: "running" }), "active");
  assert.equal(ringToneForAgent({ status: "idle", requiresAttention: true }), "warning");
  assert.equal(ringToneForAgent({ status: "error" }), "danger");
  assert.equal(ringToneForAgent({ status: "closed" }), "muted");
});

test("compact chip window caps and counts overflow", () => {
  const agents = Array.from({ length: 8 }, (_, index) => agent(`a${index}`));
  const window = compactChipWindow(agents, 6);
  assert.equal(window.visible.length, 6);
  assert.equal(window.overflow, 2);
});

test("tier control labels are ordered and mark the current tier", () => {
  assert.deepEqual(tierControlOptions("main"), [
    { tier: "here", label: "Here", selected: false },
    { tier: "main", label: "Main", selected: true },
    { tier: "everywhere", label: "Everywhere", selected: false },
  ]);
  assert.deepEqual(Object.keys(tierControlOptions("here")[0]), ["tier", "label", "selected"]);
});

test("open agent chips are hidden by default and filled on request", () => {
  const agents = [agent("a1"), agent("a2")];
  assert.deepEqual(
    visibleFollowingAgents(agents, ["a1"], "hidden").map((entry) => entry.id),
    ["a2"],
  );
  assert.deepEqual(
    visibleFollowingAgents(agents, ["a1"], "filled").map((entry) => entry.id),
    ["a1", "a2"],
  );
  assert.equal(compactChipWindow(visibleFollowingAgents(agents, ["a1"], "hidden")).visible.length, 1);
  assert.equal(compactChipWindow(visibleFollowingAgents(agents, ["a1"], "filled")).visible.length, 2);
});
