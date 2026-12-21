import assert from "node:assert/strict";
import { test } from "node:test";
import { agent } from "../test/agents";
import { buildSendSheetModel, toggleWorkspaceSelection } from "./send-sheet-model";

const agents = [
  agent({ id: "here-idle", title: "Here Idle", workspaceId: "w1", workspaceName: "Alpha", status: "idle", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
  agent({ id: "here-busy", title: "Here Busy", workspaceId: "w1", workspaceName: "Alpha", status: "running" }),
  agent({ id: "here-closed", title: "Here Closed", workspaceId: "w1", workspaceName: "Alpha", status: "closed" }),
  agent({ id: "other-idle", title: "Other Idle", workspaceId: "w2", workspaceName: "Beta", status: "idle" }),
  agent({ id: "me", title: "Me", workspaceId: "w1", workspaceName: "Alpha", status: "idle" }),
];

const filters = {
  query: "",
  idleOnly: false,
  unreachableOnly: false,
  collapsedWorkspaceIds: [],
};

test("workspaces are current-first, with selectable ids excluding self and unreachable", () => {
  const model = buildSendSheetModel({
    agents,
    currentWorkspaceId: "w1",
    currentAgentId: "me",
    selectedIds: [],
    filters,
  });
  assert.deepEqual(model.workspaces.map((workspace) => workspace.workspaceName), ["Alpha", "Beta"]);
  assert.deepEqual(model.workspaces[0].selectableIds, ["here-busy", "here-idle"]);
  assert.equal(model.workspaces[0].busyCount, 1);
});

test("counts and filter chips narrow the list", () => {
  const idle = buildSendSheetModel({
    agents,
    currentWorkspaceId: "w1",
    currentAgentId: "me",
    selectedIds: [],
    filters: { ...filters, idleOnly: true },
  });
  assert.equal(idle.idleCount, 2);
  assert.equal(idle.unreachableCount, 1);
  assert.equal(idle.workspaces[0].agents.some((entry) => entry.id === "here-busy"), false);

  const unreachable = buildSendSheetModel({
    agents,
    currentWorkspaceId: "w1",
    currentAgentId: "me",
    selectedIds: [],
    filters: { ...filters, unreachableOnly: true },
  });
  assert.deepEqual(unreachable.workspaces.map((workspace) => workspace.agents.map((a) => a.id)), [["here-closed"]]);
});

test("search filters by agent or workspace name", () => {
  const model = buildSendSheetModel({
    agents,
    currentWorkspaceId: "w1",
    currentAgentId: "me",
    selectedIds: [],
    filters: { ...filters, query: "beta" },
  });
  assert.deepEqual(model.workspaces.map((workspace) => workspace.workspaceName), ["Beta"]);
});

test("suggested excludes self and unreachable, and the button reflects selection", () => {
  const model = buildSendSheetModel({
    agents,
    currentWorkspaceId: "w1",
    currentAgentId: "me",
    selectedIds: ["here-idle", "other-idle"],
    filters,
    suggestedCount: 3,
    hasMessage: true,
  });
  assert.equal(model.suggested.some((entry) => entry.id === "me"), false);
  assert.equal(model.suggested.some((entry) => entry.id === "here-closed"), false);
  assert.equal(model.buttonLabel, "Send to 2 agents");
  assert.equal(
    buildSendSheetModel({
      agents,
      currentWorkspaceId: "w1",
      currentAgentId: "me",
      selectedIds: [],
      filters,
    }).buttonLabel,
    "Select agents",
  );
});

test("a workspace checkbox selects or clears all its selectable agents", () => {
  const workspace = { selectableIds: ["a1", "a2"] };
  assert.deepEqual(toggleWorkspaceSelection([], workspace), ["a1", "a2"]);
  assert.deepEqual(toggleWorkspaceSelection(["a1", "a2", "b1"], workspace), ["b1"]);
});
