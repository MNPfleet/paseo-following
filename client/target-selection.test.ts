import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTargetOptions } from "./picker-model";
import {
  clearSelectedTarget,
  getSelectedTarget,
  setSelectedTarget,
  subscribeSelectedTarget,
  type SelectedTarget,
} from "./target-selection";
import type { AliasAgent } from "../shared/resolve";

const ellis: SelectedTarget = {
  agentId: "a2",
  name: "Ellis",
  status: "idle",
  workspaceId: "w2",
  workspaceName: "Beta",
};

function agent(overrides: Partial<AliasAgent> & { id: string }): AliasAgent {
  return {
    title: overrides.id,
    labels: {},
    status: "idle",
    archivedAt: null,
    ...overrides,
  };
}

test("picker selection is per agent, readable, and clearable", () => {
  assert.equal(getSelectedTarget("me"), null);
  setSelectedTarget("me", ellis);
  assert.deepEqual(getSelectedTarget("me"), ellis);
  assert.equal(getSelectedTarget("other"), null);

  setSelectedTarget("other", { ...ellis, agentId: "a3", name: "Other" });
  clearSelectedTarget("me");
  assert.equal(getSelectedTarget("me"), null);
  assert.equal(getSelectedTarget("other")?.name, "Other");
  clearSelectedTarget("other");
});

test("picker selection notifies only its agent's subscribers", () => {
  let meUpdates = 0;
  let otherUpdates = 0;
  const unsubscribeMe = subscribeSelectedTarget("me", () => {
    meUpdates += 1;
  });
  const unsubscribeOther = subscribeSelectedTarget("other", () => {
    otherUpdates += 1;
  });

  setSelectedTarget("me", ellis);
  assert.equal(meUpdates, 1);
  assert.equal(otherUpdates, 0);

  unsubscribeMe();
  setSelectedTarget("me", null);
  assert.equal(meUpdates, 1);
  unsubscribeOther();
});

test("picker options put this workspace first and describe status, workspace, and locality", () => {
  const agents = [
    agent({ id: "a2", title: "Ellis", status: "running", workspaceId: "w2", workspaceName: "Beta" }),
    agent({ id: "a1", title: "Builder", status: "idle", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "me", title: "Caller", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "old", title: "Archived", archivedAt: "2026-01-01T00:00:00Z", workspaceId: "w1" }),
  ];
  const options = buildTargetOptions(agents, "", "w1", "me");
  assert.deepEqual(options.map((option) => option.id), ["a1", "a2"]);
  assert.equal(options[0].label, "Builder");
  assert.match(options[0].description, /idle/);
  assert.match(options[0].description, /this workspace/);
  assert.match(options[1].description, /Beta/);
  assert.doesNotMatch(options[1].description, /this workspace/);
});

test("picker search ranks matches inside the current workspace first", () => {
  const agents = [
    agent({ id: "other", title: "Ellis", workspaceId: "w2", workspaceName: "Beta" }),
    agent({ id: "here", title: "Ellis Helper", workspaceId: "w1", workspaceName: "Alpha" }),
  ];
  const options = buildTargetOptions(agents, "ellis", "w1", "me");
  assert.deepEqual(options.map((option) => option.id), ["here", "other"]);
});
