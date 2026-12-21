import assert from "node:assert/strict";
import { test } from "node:test";
import { agent } from "../test/agents";
import {
  healthCountsFor,
  shouldShowHealthLine,
  healthSegments,
  followingSegmentModel,
  tierPressState,
  liveActivityLine,
  liveAvatarWindow,
  tapFollowingAdd,
  tapFollowingAgent,
  tapLiveLine,
} from "./following-row-model";

test("ultra segments keep chip order, status tones, and the add control", () => {
  const model = followingSegmentModel([
    agent("a1", { status: "idle" }),
    agent("a2", { status: "running" }),
    agent("a3", { status: "idle", requiresAttention: true }),
    agent("a4", { status: "closed" }),
  ]);
  assert.deepEqual(model.segments.map((segment) => segment.agentId), ["a1", "a2", "a3", "a4"]);
  assert.deepEqual(model.segments.map((segment) => segment.tone), [
    "success",
    "active",
    "warning",
    "muted",
  ]);
  assert.equal(model.showAdd, true);
});

test("live avatars overlap a few then summarise the rest and keep add", () => {
  const window = liveAvatarWindow(["a1", "a2", "a3", "a4"].map((id) => agent(id)), 3);
  assert.deepEqual(window.visible.map((entry) => entry.id), ["a1", "a2", "a3"]);
  assert.equal(window.overflow, 1);
  assert.equal(window.showAdd, true);
});

test("the live line picks the most recent agent, ellipsizes its name, and shows time", () => {
  const lines = liveActivityLine(
    [
      agent("old", { title: "Old Agent", status: "running", lastUserMessageAt: "2026-01-01T00:00:00Z" }),
      agent("new", {
        title: "Also while you were away this is a very long name",
        status: "idle",
        lastUserMessageAt: "2026-01-01T01:00:00Z",
      }),
    ],
    new Date("2026-01-01T02:00:00Z"),
    16,
  );
  assert.equal(lines.agentId, "new");
  assert.match(lines.text, /^Also while you… went idle · 1h$/);
});

test("tap mapping: agents open cards, add opens the sheet, live line expands/collapses", () => {
  assert.deepEqual(tapFollowingAgent("a1"), { kind: "card", agentId: "a1" });
  assert.deepEqual(tapFollowingAdd(), { kind: "sheet" });
  assert.deepEqual(tapLiveLine(false), { kind: "expand" });
  assert.deepEqual(tapLiveLine(true), { kind: "collapse" });
});

test("health counts follow the tier's agents into idle, busy, and issues", () => {
  const agents = [
    agent("a1", { status: "idle" }),
    agent("a2", { status: "running" }),
    agent("a3", { status: "idle", requiresAttention: true }),
    agent("a4", { status: "closed" }),
    agent("a5", { status: "error" }),
  ];
  assert.deepEqual(healthCountsFor(agents), { idle: 1, busy: 1, issues: 3 });
  assert.deepEqual(healthCountsFor(agents.slice(0, 1)), { idle: 1, busy: 0, issues: 0 });
});

test("health segments omit zero categories and only show issues above zero", () => {
  assert.deepEqual(healthSegments({ idle: 2, busy: 0, issues: 0 }), [
    { kind: "idle", count: 2, label: "2 idle" },
  ]);
  assert.deepEqual(healthSegments({ idle: 0, busy: 1, issues: 0 }), [
    { kind: "busy", count: 1, label: "1 busy" },
  ]);
  assert.deepEqual(healthSegments({ idle: 0, busy: 0, issues: 0 }), []);
  assert.equal(healthSegments({ idle: 0, busy: 0, issues: 2 })[0].kind, "issues");
});

test("tapping the active tier collapses the expanded Detailed row", () => {
  assert.deepEqual(
    tierPressState({ setting: "compact", currentTier: "here", pressedTier: "here", expanded: true }),
    { tier: "here", expanded: false },
  );
  assert.deepEqual(
    tierPressState({ setting: "compact", currentTier: "here", pressedTier: "main", expanded: true }),
    { tier: "main", expanded: true },
  );
  assert.deepEqual(
    tierPressState({ setting: "detailed", currentTier: "here", pressedTier: "here", expanded: false }),
    { tier: "here", expanded: false },
  );
});

test("the health line belongs only to the Detailed style", () => {
  assert.equal(shouldShowHealthLine("detailed"), true);
  assert.equal(shouldShowHealthLine("compact"), false);
  assert.equal(shouldShowHealthLine("ultra"), false);
  assert.equal(shouldShowHealthLine("live"), false);
});
