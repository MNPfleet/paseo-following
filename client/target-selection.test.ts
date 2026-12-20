import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearSelectedTarget,
  getSelectedTarget,
  getSelectedTargets,
  setSelectedTarget,
  setSelectedTargets,
  subscribeSelectedTarget,
  toggleSelectedTarget,
  type SelectedTarget,
} from "./target-selection";

const ellis: SelectedTarget = {
  id: "a2",
  name: "Ellis",
  status: "idle",
  workspaceId: "w2",
  workspaceName: "Beta",
};

test("picker selection is per agent, readable, and clearable", () => {
  assert.equal(getSelectedTarget("me"), null);
  setSelectedTarget("me", ellis);
  assert.deepEqual(getSelectedTarget("me"), ellis);
  assert.equal(getSelectedTarget("other"), null);

  setSelectedTarget("other", { ...ellis, id: "a3", name: "Other" });
  clearSelectedTarget("me");
  assert.equal(getSelectedTarget("me"), null);
  assert.equal(getSelectedTarget("other")?.name, "Other");
  clearSelectedTarget("other");
});

test("multiple targets are kept together and toggle individually", () => {
  const builder = { ...ellis, id: "a4", name: "Builder" };
  setSelectedTargets("me", [ellis, builder]);
  assert.deepEqual(getSelectedTargets("me").map((target) => target.id), ["a2", "a4"]);
  assert.equal(getSelectedTarget("me")?.id, "a2");

  toggleSelectedTarget("me", ellis);
  assert.deepEqual(getSelectedTargets("me").map((target) => target.id), ["a4"]);
  toggleSelectedTarget("me", ellis);
  assert.deepEqual(getSelectedTargets("me").map((target) => target.id), ["a4", "a2"]);
  clearSelectedTarget("me");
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
