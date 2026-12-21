import assert from "node:assert/strict";
import { test } from "node:test";
import { agent } from "../test/agents";
import {
  broadcastResults,
  pickerButtonLabel,
  quickSelection,
  toggleSelection,
} from "./multi-picker-model";
import {
  idleAgentsInWorkspace,
  pillLabel,
  selectedAgentChips,
  prefillDecision,
  shouldShowToPill,
  suggestedAgents,
  suggestedSubtitle,
  toPopoverModel,
} from "./to-pill-model";

test("the To pill is hidden only when there is no target and other chips exist", () => {
  assert.equal(shouldShowToPill(false, 0), true);
  assert.equal(shouldShowToPill(false, 2), false);
  assert.equal(shouldShowToPill(true, 2), true);
});

test("suggested agents are current-workspace, idle, and recent first, capped at three", () => {
  const agents = [
    agent({ id: "other-busy", title: "Other Busy", workspaceId: "w2", workspaceName: "Beta", status: "running", lastUserMessageAt: "2026-01-04T00:00:00Z" }),
    agent({ id: "here-idle-old", title: "Here Old", workspaceId: "w1", workspaceName: "Alpha", status: "idle", lastUserMessageAt: "2026-01-01T00:00:00Z" }),
    agent({ id: "here-idle-new", title: "Here New", workspaceId: "w1", workspaceName: "Alpha", status: "idle", lastUserMessageAt: "2026-01-03T00:00:00Z" }),
    agent({ id: "here-busy", title: "Here Busy", workspaceId: "w1", workspaceName: "Alpha", status: "running", lastUserMessageAt: "2026-01-05T00:00:00Z" }),
    agent({ id: "me", title: "Me", workspaceId: "w1", status: "idle" }),
    agent({ id: "closed", title: "Closed", workspaceId: "w1", status: "closed" }),
  ];
  const suggested = suggestedAgents(agents, "w1", "me");
  assert.deepEqual(suggested.map((entry) => entry.id), [
    "here-idle-new",
    "here-idle-old",
    "here-busy",
  ]);
});

test("all idle here only counts open idle agents in this workspace", () => {
  const agents = [
    agent({ id: "a1", workspaceId: "w1", status: "idle" }),
    agent({ id: "a2", workspaceId: "w1", status: "running" }),
    agent({ id: "a3", workspaceId: "w2", status: "idle" }),
    agent({ id: "a4", workspaceId: "w1", status: "closed" }),
    agent({ id: "me", workspaceId: "w1", status: "idle" }),
  ];
  assert.deepEqual(idleAgentsInWorkspace(agents, "w1", "me").map((entry) => entry.id), ["a1"]);
});

test("the pill label reflects zero, one, or many targets", () => {
  assert.equal(pillLabel([]), "To: pick target");
  assert.equal(pillLabel([{ name: "Ellis" }]), "To: Ellis");
  assert.equal(pillLabel([{ name: "Ellis" }, { name: "Builder" }]), "To: 2 agents");
});

test("card-open prefill only happens when enabled and the composer is empty", () => {
  assert.equal(prefillDecision(true, ""), true);
  assert.equal(prefillDecision(true, "   "), true);
  assert.equal(prefillDecision(true, "typed"), false);
  assert.equal(prefillDecision(false, ""), false);
});

test("suggested subtitles name kind, workspace, and status", () => {
  const subject = agent({
    id: "a1",
    title: "Ellis",
    labels: { role: "reviewer" },
    workspaceName: "Alpha",
    status: "idle",
    lastUserMessageAt: "2026-01-02T10:00:00Z",
  });
  assert.equal(
    suggestedSubtitle(subject, new Date("2026-01-02T12:00:00Z")),
    "reviewer · Alpha · idle 2h",
  );
});

test("the quick popover section model has suggestions, counts, labels, and swap", () => {
  const agents = [
    agent({ id: "here-idle", title: "Here Idle", workspaceId: "w1", workspaceName: "Alpha", status: "idle", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
    agent({ id: "here-busy", title: "Here Busy", workspaceId: "w1", workspaceName: "Alpha", status: "running" }),
    agent({ id: "there-idle", title: "There Idle", workspaceId: "w2", workspaceName: "Beta", status: "idle" }),
    agent({ id: "closed", title: "Closed", workspaceId: "w1", status: "closed" }),
    agent({ id: "me", title: "Me", workspaceId: "w1", status: "idle" }),
  ];
  const model = toPopoverModel({
    agents,
    currentWorkspaceId: "w1",
    currentAgentId: "me",
    selectedIds: ["here-idle"],
  });
  assert.deepEqual(model.suggested.map((entry) => entry.id), ["here-idle", "here-busy", "there-idle"]);
  assert.deepEqual(model.idleHere.map((entry) => entry.id), ["here-idle"]);
  assert.equal(model.allAgentsCount, 3);
  assert.equal(model.selectionLabel, "To: Here Idle");

  const many = toPopoverModel({
    agents,
    currentWorkspaceId: "w1",
    currentAgentId: "me",
    selectedIds: ["here-idle", "here-busy"],
    includeClosed: true,
  });
  assert.equal(many.selectionLabel, "To: 2 agents");
  assert.equal(many.allAgentsCount, 4);
});

test("quick picker model composes suggestions, selection, idle-here, counts, label, and results", () => {
  const agents = [
    agent({ id: "a1", title: "Alpha", workspaceId: "w1", workspaceName: "Alpha", status: "idle", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
    agent({ id: "a2", title: "Beta", workspaceId: "w1", workspaceName: "Alpha", status: "running" }),
    agent({ id: "a3", title: "Other", workspaceId: "w2", workspaceName: "Beta", status: "idle" }),
  ];
  const model = toPopoverModel({
    agents,
    currentWorkspaceId: "w1",
    selectedIds: [],
  });
  assert.deepEqual(model.suggested.map((entry) => entry.id), ["a1", "a2", "a3"]);
  assert.equal(model.idleHere.length, 1);
  assert.equal(model.allAgentsCount, 3);

  const selected = toggleSelection([], "a1");
  assert.deepEqual(selected, ["a1"]);
  assert.equal(pickerButtonLabel(selected.length, false), "Add 1 agent");
  assert.equal(pickerButtonLabel(selected.length, true), "Send to 1 agent");
  assert.deepEqual(broadcastResults(["a1"], { a1: { ok: true, error: null } }), [
    { agentId: "a1", label: "Queued", error: null },
  ]);
  assert.deepEqual(quickSelection([{ workspaceId: "w1", workspaceName: "Alpha", isCurrent: true, agents: [{ id: "a1", name: "Alpha", status: "idle", workspaceId: "w1", workspaceName: "Alpha", unreachable: false }] }], "idle-here"), ["a1"]);
});

test("the selected-agent strip maps ids to initials and names", () => {
  const agents = [
    agent({ id: "a1", title: "Ellis" }),
    agent({ id: "a2", title: "Builder" }),
  ];
  assert.deepEqual(selectedAgentChips(agents, ["a2", "missing"]), [
    { id: "a2", name: "Builder", initial: "B" },
    { id: "missing", name: "missing", initial: "M" },
  ]);
});
