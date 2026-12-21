import assert from "node:assert/strict";
import { test } from "node:test";
import { agent } from "../test/agents";
import {
  agentStatusLabel,
  broadcastResults,
  flattenSections,
  dropEmptySections,
  multiPickerSections,
  pickerButtonLabel,
  quickSelection,
  toggleSelection,
} from "./multi-picker-model";

const agents = [
  agent({ id: "here-idle", title: "Here Idle", workspaceId: "w1", workspaceName: "Alpha", status: "idle" }),
  agent({ id: "here-busy", title: "Here Busy", workspaceId: "w1", workspaceName: "Alpha", status: "running" }),
  agent({ id: "here-closed", title: "Here Closed", workspaceId: "w1", workspaceName: "Alpha", status: "closed" }),
  agent({ id: "there-idle", title: "There Idle", workspaceId: "w2", workspaceName: "Beta", status: "idle" }),
  agent({ id: "me", title: "Me", workspaceId: "w1", workspaceName: "Alpha", status: "idle" }),
];

test("agents are grouped by workspace, current first, without the caller", () => {
  const sections = multiPickerSections(agents, "w1", "me");
  assert.deepEqual(sections.map((section) => section.workspaceName), ["Alpha", "Beta"]);
  assert.equal(sections[0].isCurrent, true);
  assert.equal(flattenSections(sections).some((entry) => entry.id === "me"), false);
});

test("selection toggles on and off", () => {
  assert.deepEqual(toggleSelection([], "a1"), ["a1"]);
  assert.deepEqual(toggleSelection(["a1"], "a2"), ["a1", "a2"]);
  assert.deepEqual(toggleSelection(["a1", "a2"], "a1"), ["a2"]);
});

test("quick select picks idle agents only, here or everywhere, or clears", () => {
  const sections = multiPickerSections(agents, "w1", "me");
  assert.deepEqual(quickSelection(sections, "idle-here"), ["here-idle"]);
  assert.deepEqual(quickSelection(sections, "idle"), ["here-idle", "there-idle"]);
  assert.deepEqual(quickSelection(sections, "clear"), []);
});

test("unreachable rows are labelled when included, and excluded from idle quick select", () => {
  const sections = multiPickerSections(agents, "w1", "me", true);
  const closed = flattenSections(sections).find((entry) => entry.id === "here-closed");
  assert.ok(closed);
  assert.equal(agentStatusLabel(closed).label, "Unreachable");
  assert.equal(agentStatusLabel(closed).tone, "danger");
  assert.equal(quickSelection(sections, "idle").includes("here-closed"), false);
});

test("status labels name what is known", () => {
  const sections = multiPickerSections(agents, "w1", "me");
  const rows = flattenSections(sections);
  assert.equal(agentStatusLabel(rows.find((row) => row.id === "here-idle")!).label, "Idle");
  assert.equal(agentStatusLabel(rows.find((row) => row.id === "here-busy")!).label, "Busy · queues");
});

test("the primary label reflects the selected count and typed message", () => {
  assert.equal(pickerButtonLabel(0, false), "Select agents");
  assert.equal(pickerButtonLabel(1, false), "Add 1 agent");
  assert.equal(pickerButtonLabel(3, false), "Add 3 agents");
  assert.equal(pickerButtonLabel(1, true), "Send to 1 agent");
  assert.equal(pickerButtonLabel(3, true), "Send to 3 agents");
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

test("empty workspace groups are dropped from the sheet", () => {
  assert.deepEqual(
    dropEmptySections([
      { workspaceId: "w1", workspaceName: "Alpha", isCurrent: true, agents: [] },
      {
        workspaceId: "w2",
        workspaceName: "Beta",
        isCurrent: false,
        agents: [
          {
            id: "a1",
            name: "Ellis",
            status: "idle",
            workspaceId: "w2",
            workspaceName: "Beta",
            unreachable: false,
          },
        ],
      },
    ]).map((section) => section.workspaceId),
    ["w2"],
  );
});
