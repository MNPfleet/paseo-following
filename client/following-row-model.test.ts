import assert from "node:assert/strict";
import { test } from "node:test";
import { agent } from "../test/agents";
import { filterFollowedByTier } from "./footer-model";
import {
  shouldShowHealthLine,
  needsAttentionSummary,
  longPressNeedsAttentionLine,
  tapNeedsAttentionLine,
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

test("needs-attention counts only the tier's flagged agents, most recent first", () => {
  const agents = [
    agent("a1", { status: "error", requiresAttention: false }),
    agent("a2", { status: "idle", requiresAttention: true, lastUserMessageAt: "2026-01-01T00:00:00Z" }),
    agent("a3", { status: "idle", requiresAttention: true, lastUserMessageAt: "2026-01-02T00:00:00Z" }),
  ];
  const summary = needsAttentionSummary(agents);
  assert.equal(summary.count, 2);
  assert.equal(summary.label, "2 need you");
  assert.equal(summary.targetAgentId, "a3");
  assert.equal(summary.icon, "AlertTriangle");
  assert.deepEqual(longPressNeedsAttentionLine(summary), { kind: "open-card", agentId: "a3" });
});

test("zero flagged agents is All clear, and a single tap is inert", () => {
  const clear = needsAttentionSummary([agent("a1", { status: "error", requiresAttention: false })]);
  assert.equal(clear.count, 0);
  assert.equal(clear.label, "All clear");
  assert.equal(clear.icon, "Check");
  assert.equal(clear.targetAgentId, null);
  assert.deepEqual(longPressNeedsAttentionLine(clear), { kind: "none" });
  assert.deepEqual(tapNeedsAttentionLine(), { kind: "none" });
});

test("needs-attention counts follow the selected tier", () => {
  const agents = [
    agent("a1", { workspaceId: "w1", requiresAttention: true }),
    agent("a2", { workspaceId: "w2", requiresAttention: true }),
    agent("a3", { workspaceId: "w1", requiresAttention: false }),
  ];
  assert.equal(needsAttentionSummary(filterFollowedByTier(agents, "w1", "here")).count, 1);
  assert.equal(needsAttentionSummary(filterFollowedByTier(agents, "w1", "everywhere")).count, 2);
  assert.equal(needsAttentionSummary(filterFollowedByTier(agents, "w1", "main", ["a2"])).count, 1);
});
