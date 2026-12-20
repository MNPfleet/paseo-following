import assert from "node:assert/strict";
import { test } from "node:test";
import { agent } from "../test/agents";
import { parseRouteArgs } from "../shared/parse";
import { formatReceipt, deriveReceiptState, type ReceiptData } from "../shared/receipt";
import {
  describeResolutionError,
  resolveAlias,
  type AliasAgent,
} from "../shared/resolve";
import { applySettingsDataAction, lastPickedFor, PickerSettingsSchema, withLastPicked } from "../shared/settings";
import { annotateMessage, buildAnnotatedSegments } from "./annotate-message";
import { pressReply, replySucceeded, submitReply } from "./card-reply";
import { chipDotTone, filterFollowedByTier, hasUnreadReply, longPressChip, pressChip } from "./footer-model";
import { buildParticipantOptions, buildPickerGroups, groupPickerSections } from "./picker-model";
import { pressReadAloud, readAloudLoaded } from "./read-aloud";
import { shouldShowToPill, toPopoverModel } from "./to-pill-model";

function receipt(overrides: Partial<ReceiptData> = {}): ReceiptData {
  return {
    recordId: "r1",
    alias: "reviewer",
    state: "queued",
    targetAgentId: "a1",
    targetName: "Reviewer",
    targetWorkspaceName: "Alpha",
    hostId: "h1",
    messagePreview: "hello",
    messageLength: 5,
    bodyStored: true,
    error: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

test("/to parsing and limits", () => {
  assert.deepEqual(parseRouteArgs("@rev hello there"), {
    ok: true,
    alias: "rev",
    message: "hello there",
  });
  assert.equal(parseRouteArgs("").ok, false);
  assert.equal(parseRouteArgs("rev").ok, false);
});

test("alias resolution: exact, prefix, substring, ambiguity, cross-workspace, self-exclusion, archived, unreachable", () => {
  const base: AliasAgent[] = [
    agent({ id: "me", title: "Reviewer", workspaceId: "w1" }),
    agent({ id: "exact", title: "Review", workspaceId: "w1" }),
    agent({ id: "prefix", title: "Review Bot", workspaceId: "w1" }),
    agent({ id: "sub", title: "Senior Reviewer", workspaceId: "w2", workspaceName: "Beta" }),
    agent({ id: "amb1", title: "Twin", workspaceId: "w1" }),
    agent({ id: "amb2", title: "twin", workspaceId: "w1" }),
    agent({ id: "old", title: "Old One", archivedAt: "2026-01-01T00:00:00Z", workspaceId: "w1" }),
    agent({ id: "down", title: "Down", status: "closed", workspaceId: "w1" }),
  ];
  const options = { currentAgentId: "me", currentWorkspaceId: "w1" };
  assert.equal(resolveAlias(base, "review", options).kind, "matched");
  const prefix = resolveAlias(base.filter((a) => a.id !== "exact"), "review", options);
  assert.equal(prefix.kind === "matched" ? prefix.agent.id : "", "prefix");
  const sub = resolveAlias(base.filter((a) => !["exact", "prefix", "me"].includes(a.id)), "review", options);
  assert.equal(sub.kind === "matched" ? sub.agent.id : "", "sub");
  const ambiguous = resolveAlias(base, "twin", options);
  assert.equal(ambiguous.kind, "ambiguous");
  if (ambiguous.kind === "ambiguous") assert.match(describeResolutionError(ambiguous), /Twin/);
  const cross = resolveAlias(base.filter((a) => a.id !== "me"), "senior", options);
  assert.equal(cross.kind === "matched" ? cross.agent.id : "", "sub");
  const self = resolveAlias(base, "reviewer", options);
  assert.notEqual(self.kind === "matched" ? self.agent.id : null, "me");
  assert.equal(resolveAlias(base, "old one", options).kind, "archived");
  assert.equal(resolveAlias(base, "down", options).kind, "unreachable");
});

test("receipt states and honest wording", () => {
  const queued = formatReceipt(receipt());
  assert.equal(queued.stateLabel, "Queued");
  assert.match(queued.footer ?? "", /will be delivered/);
  const working = formatReceipt(receipt(), {
    status: "running",
    lastActivityAt: "2026-01-01T00:01:00.000Z",
  });
  assert.equal(working.stateLabel, "Working");
  const idle = deriveReceiptState(receipt(), {
    status: "idle",
    lastActivityAt: "2026-01-01T00:02:00.000Z",
  });
  assert.equal(idle.label, "Idle");
  const failed = formatReceipt(receipt({ state: "failed", error: "offline" }));
  assert.equal(failed.stateLabel, "Failed");
  assert.doesNotMatch(
    [queued.title, queued.detail, queued.footer, failed.title, failed.detail, failed.footer].join(" "),
    /\bdone\b|\banswered\b/i,
  );
});

test("picker: dedupe, workspace grouping, Here/Everywhere, cap, recents", () => {
  const agents = [
    agent({ id: "a1", title: "Ellis", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "a2", title: "ellis", workspaceId: "w1", workspaceName: "Alpha" }),
    agent({ id: "a3", title: "Builder", workspaceId: "w2", workspaceName: "Beta" }),
    ...Array.from({ length: 25 }, (_, index) =>
      agent({ id: `g${index}`, title: `Group ${index}`, workspaceId: "w2", workspaceName: "Beta" }),
    ),
  ];
  const groups = buildPickerGroups(agents, { currentWorkspaceId: "w1", includeAllWorkspaces: true });
  assert.equal(groups.filter((group) => group.name.toLowerCase() === "ellis").length, 1);
  assert.equal(groupPickerSections(groups, "w1")[0].isCurrent, true);
  assert.deepEqual(
    filterFollowedByTier(agents, "w1", "here").every((entry) => entry.workspaceId === "w1"),
    true,
  );
  assert.equal(buildParticipantOptions(agents, "", [], "w1").length, 20);
  const settings = withLastPicked(PickerSettingsSchema.parse({}), "w1", "a1");
  assert.equal(lastPickedFor(settings, "w1"), "a1");
});

test("footer model: two-card rule, unread lighting, pill visibility", () => {
  let state = { expandedAgentIds: [] as string[] };
  state = pressChip(state, "a1");
  state = longPressChip(state, "a2");
  assert.deepEqual(state.expandedAgentIds, ["a1", "a2"]);
  state = longPressChip(state, "a3");
  assert.deepEqual(state.expandedAgentIds, ["a1", "a2"]);
  assert.equal(
    hasUnreadReply(
      [{ timestamp: "2026-01-01T00:01:00.000Z", item: { type: "assistant_message", text: "hi" } }],
      null,
    ),
    true,
  );
  assert.equal(chipDotTone({ status: "running" }), "working");
  assert.equal(shouldShowToPill(false, 0), true);
  assert.equal(shouldShowToPill(false, 1), false);
});

test("skim annotation spans and dimming", () => {
  const text = "This is important.\n\nPlain paragraph.";
  const spans = annotateMessage(text);
  assert.ok(spans.length > 0);
  for (const span of spans) assert.equal(text.slice(span.start, span.end), span.text);
  const segments = buildAnnotatedSegments(text, spans);
  assert.equal(segments.map((segment) => segment.text).join(""), text);
  assert.equal(segments.find((segment) => segment.text.includes("Plain paragraph"))?.dimmed, true);
});

test("reply state machine", () => {
  const sending = submitReply(pressReply("idle"));
  assert.equal(sending, "sending");
  assert.equal(replySucceeded(sending), "sent");
});

test("read-aloud states", () => {
  const loading = pressReadAloud("idle");
  assert.equal(loading, "loading");
  assert.equal(readAloudLoaded(loading), "speaking");
  assert.equal(pressReadAloud("speaking"), "speaking");
});

test("settings defaults, round-trip, reset, and prefill default off", () => {
  const defaults = PickerSettingsSchema.parse({});
  assert.equal(defaults.prefillOnCardOpen, false);
  assert.equal(defaults.suggestedAgentCount, 3);
  const custom = PickerSettingsSchema.parse({ suggestedAgentCount: 5, quickReplyPresets: ["More"] });
  assert.equal(PickerSettingsSchema.parse(JSON.parse(JSON.stringify(custom))).suggestedAgentCount, 5);
  assert.deepEqual(applySettingsDataAction(custom, "reset-all"), defaults);
});

test("To pill popover sections", () => {
  const agents = [
    agent({ id: "a1", title: "Alpha", workspaceId: "w1", status: "idle", lastUserMessageAt: "2026-01-02T00:00:00Z" }),
    agent({ id: "a2", title: "Beta", workspaceId: "w1", status: "running" }),
    agent({ id: "a3", title: "Other", workspaceId: "w2", status: "idle" }),
    agent({ id: "me", title: "Me", workspaceId: "w1", status: "idle" }),
  ];
  const model = toPopoverModel({
    agents,
    currentWorkspaceId: "w1",
    currentAgentId: "me",
    selectedIds: ["a1"],
  });
  assert.deepEqual(model.suggested.map((entry) => entry.id), ["a1", "a2", "a3"]);
  assert.equal(model.idleHere.length, 1);
  assert.equal(model.allAgentsCount, 3);
  assert.equal(model.selectionLabel, "To: Alpha");
  assert.deepEqual(model.swapNextIds, ["a2"]);
});
