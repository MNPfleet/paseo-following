import assert from "node:assert/strict";
import { test } from "node:test";
import type { AliasAgent } from "../shared/resolve";
import {
  buildParticipantOptions,
  buildPickerGroups,
  filterPickerAgents,
  flattenPickerRows,
  formatRelativeTime,
  groupPickerAgents,
  groupPickerSections,
  pickerEmptyState,
  replyTargetFor,
  toggleIncludeAll,
  topPickerPick,
  type PickerAgentSeat,
} from "./picker-model";

function agent(overrides: Partial<AliasAgent> & { id: string }): AliasAgent {
  return {
    title: overrides.id,
    labels: {},
    status: "idle",
    archivedAt: null,
    workspaceId: "w1",
    workspaceName: "Alpha",
    lastUserMessageAt: null,
    ...overrides,
  };
}

const options = { currentWorkspaceId: "w1", includeAllWorkspaces: false, currentAgentId: "me" };

test("groups by name and keeps the most recently active seat", () => {
  const groups = groupPickerAgents([
    agent({ id: "old", title: "Ellis", lastUserMessageAt: "2026-01-01T00:00:00Z", workspaceName: "Alpha" }),
    agent({ id: "new", title: "ellis", lastUserMessageAt: "2026-01-02T00:00:00Z", workspaceName: "Beta" }),
    agent({ id: "other", title: "Builder", lastUserMessageAt: "2026-01-03T00:00:00Z" }),
  ]);
  const ellis = groups.find((group) => group.name.toLowerCase() === "ellis");
  assert.ok(ellis);
  assert.equal(ellis.count, 2);
  assert.equal(ellis.primary.agentId, "new");
  assert.equal(ellis.workspaceName, "Beta");
  assert.deepEqual(ellis.seats.map((seat) => seat.agentId), ["new", "old"]);
});

test("closed and archived agents are filtered out", () => {
  const filtered = filterPickerAgents(
    [
      agent({ id: "open" }),
      agent({ id: "closed", status: "closed" }),
      agent({ id: "archived", archivedAt: "2026-01-01T00:00:00Z" }),
      agent({ id: "me" }),
    ],
    options,
  );
  assert.deepEqual(filtered.map((entry) => entry.id), ["open"]);
});

test("default scope is this workspace; the toggle includes the others", () => {
  const agents = [
    agent({ id: "here", workspaceId: "w1" }),
    agent({ id: "there", workspaceId: "w2", workspaceName: "Beta" }),
  ];
  assert.deepEqual(
    filterPickerAgents(agents, options).map((entry) => entry.id),
    ["here"],
  );
  assert.deepEqual(
    filterPickerAgents(agents, { ...options, includeAllWorkspaces: true }).map((entry) => entry.id),
    ["here", "there"],
  );
});

test("query filters client-side across names, statuses, and workspaces", () => {
  const agents = [
    agent({ id: "a1", title: "Ellis", workspaceId: "w1", workspaceName: "Alpha", status: "running", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
    agent({ id: "a2", title: "Builder", workspaceId: "w1", workspaceName: "Alpha", lastUserMessageAt: "2026-01-01T00:00:00Z" }),
  ];
  assert.deepEqual(buildPickerGroups(agents, options, "elli").map((g) => g.name), ["Ellis"]);
  assert.deepEqual(buildPickerGroups(agents, options, "running").map((g) => g.name), ["Ellis"]);
  assert.deepEqual(buildPickerGroups(agents, options, "alpha").map((g) => g.name), ["Ellis", "Builder"]);
});

test("the top row is the most recent group's primary seat", () => {
  const groups = groupPickerAgents([
    agent({ id: "older", title: "Older", lastUserMessageAt: "2026-01-01T00:00:00Z" }),
    agent({ id: "newer", title: "Newer", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
  ]);
  const rows = flattenPickerRows(groupPickerSections(groups, "w1"), new Set());
  assert.equal(rows[0].kind, "group");
  assert.equal(topPickerPick(rows)?.agentId, "newer");
});

test("expanded seats are rows and the list is capped at 20", () => {
  const groups = groupPickerAgents([
    agent({ id: "a1", title: "Same", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
    agent({ id: "a2", title: "Same", lastUserMessageAt: "2026-01-01T00:00:00Z" }),
    ...Array.from({ length: 25 }, (_, index) =>
      agent({ id: `g${index}`, title: `Group ${index}` }),
    ),
  ]);
  const key = groups.find((group) => group.name === "Same")?.key;
  assert.ok(key);
  const rows = flattenPickerRows(groupPickerSections(groups, "w1"), new Set([key]));
  assert.equal(rows.length, 20);
  assert.equal(rows[1].kind, "seat");
});

test("relative recency is compact and stable", () => {
  const now = new Date("2026-01-02T12:00:00Z");
  assert.equal(formatRelativeTime("2026-01-02T11:59:30Z", now), "just now");
  assert.equal(formatRelativeTime("2026-01-02T10:00:00Z", now), "2h ago");
  assert.equal(formatRelativeTime("2026-01-01T12:00:00Z", now), "1d ago");
  assert.equal(formatRelativeTime(null, now), "no activity");
});

const parentSeat: PickerAgentSeat = {
  agentId: "parent",
  name: "Captain",
  status: "idle",
  workspaceId: "w1",
  workspaceName: "Alpha",
  lastUserMessageAt: "2026-01-02T10:00:00Z",
};

test("the quick reply row appears only for an active parent", () => {
  assert.equal(replyTargetFor({ parentAgentId: "parent" }, parentSeat)?.agentId, "parent");
  assert.equal(replyTargetFor({ parentAgentId: null }, parentSeat), null);
  assert.equal(replyTargetFor({ parentAgentId: "parent" }, { ...parentSeat, status: "closed" }), null);
  assert.equal(replyTargetFor({ parentAgentId: "other" }, parentSeat), null);
  assert.equal(replyTargetFor({ parentAgentId: "parent" }, null), null);
});

test("the quick reply row is the first keyboard row when present", () => {
  const groups = groupPickerAgents([agent({ id: "a1", title: "Ellis" })]);
  const rows = flattenPickerRows(groupPickerSections(groups, "w1"), new Set(), 20, parentSeat);
  assert.equal(rows[0].kind, "reply");
  assert.equal(topPickerPick(rows)?.agentId, "parent");
});

test("pressing the workspace-scope row flips the toggle", () => {
  assert.equal(toggleIncludeAll(false), true);
  assert.equal(toggleIncludeAll(true), false);
});

test("the empty state explains the workspace scope and offers a one-tap switch", () => {
  const empty = pickerEmptyState(false, "");
  assert.equal(empty.message, "No other open agents in this workspace.");
  assert.equal(empty.actionLabel, "Show agents from all workspaces");
  assert.equal(toggleIncludeAll(false), true);

  assert.deepEqual(pickerEmptyState(true, ""), { message: "No agents match.", actionLabel: null });
  assert.deepEqual(pickerEmptyState(false, "zzz"), { message: "No agents match.", actionLabel: null });
});

test("sections put the current workspace first and label the others", () => {
  const groups = groupPickerAgents([
    agent({ id: "b1", title: "Beta Agent", workspaceId: "w2", workspaceName: "Beta" }),
    agent({ id: "a1", title: "Alpha Agent", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "b2", title: "Beta Two", workspaceId: "w2", workspaceName: "Beta" }),
  ]);
  const sections = groupPickerSections(groups, "w1");
  assert.deepEqual(sections.map((section) => section.workspaceName), ["Alpha", "Beta"]);
  assert.equal(sections[0].isCurrent, true);
  assert.equal(sections[1].groups.length, 2);
});

test("participant options reuse the picker model and exclude existing members", () => {
  const agents = [
    agent({ id: "a1", title: "Ellis", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "a2", title: "Ellis Helper", workspaceId: "w2", workspaceName: "Beta" }),
    agent({ id: "a3", title: "Builder", workspaceId: "w1", workspaceName: "Alpha" }),
  ];
  assert.deepEqual(
    buildParticipantOptions(agents, "", ["a1"]).map((group) => group.primary.agentId),
    ["a3", "a2"],
  );
  assert.deepEqual(
    buildParticipantOptions(agents, "ellis", []).map((group) => group.primary.agentId),
    ["a1", "a2"],
  );
});
