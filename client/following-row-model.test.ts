import assert from "node:assert/strict";
import { test } from "node:test";
import { agent } from "../test/agents";
import {
  activityPhrase,
  followingHeaderView,
  followingSegmentModel,
  tapAgentHeader,
  tapHeaderLine,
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

test("the Following header defaults to the target, then shows tapped activity, then resets", () => {
  const agents = [
    agent("a1", { title: "Ellis", status: "idle", lastUserMessageAt: "2026-01-01T01:38:00Z" }),
    agent("a2", { title: "Builder", status: "running", lastUserMessageAt: "2026-01-01T01:56:00Z" }),
  ];
  let state = tapHeaderLine();
  assert.deepEqual(
    followingHeaderView({ state, targets: [{ name: "Ellis" }], agents, now: new Date("2026-01-01T02:00:00Z") }),
    { icon: "ArrowRight", text: "Ellis", muted: false, agentId: null },
  );
  assert.equal(
    followingHeaderView({ state, targets: [], agents, now: new Date("2026-01-01T02:00:00Z") }).text,
    "No target",
  );
  assert.equal(
    followingHeaderView({ state, targets: [], agents, now: new Date("2026-01-01T02:00:00Z") }).muted,
    true,
  );

  state = tapAgentHeader(state, "a1");
  assert.deepEqual(
    followingHeaderView({ state, targets: [{ name: "Ellis" }], agents, now: new Date("2026-01-01T02:00:00Z") }),
    { icon: "Clock", text: "Idle · 22m", muted: false, agentId: "a1" },
  );

  state = tapHeaderLine();
  assert.equal(state.activityAgentId, null);
});

test("activity phrases map every status honestly", () => {
  assert.equal(activityPhrase({ status: "idle" }), "Idle");
  assert.equal(activityPhrase({ status: "running" }), "Busy");
  assert.equal(activityPhrase({ status: "initializing" }), "Busy");
  assert.equal(activityPhrase({ status: "idle", requiresAttention: true }), "Needs attention");
  assert.equal(activityPhrase({ status: "closed" }), "Unreachable");
  assert.equal(activityPhrase({ status: "error" }), "Error");
});
