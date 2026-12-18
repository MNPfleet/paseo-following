import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildMessagePreview,
  DeliveryStateSchema,
  deriveReceiptState,
  formatReceipt,
  receiptDeepLink,
  ReceiptStateSchema,
  type ReceiptData,
} from "./receipt";

function data(overrides: Partial<ReceiptData> = {}): ReceiptData {
  return {
    recordId: "r1",
    alias: "reviewer",
    state: "queued",
    targetAgentId: "a1",
    targetName: "Reviewer",
    targetWorkspaceName: null,
    hostId: "host-1",
    messagePreview: "hello",
    messageLength: 5,
    bodyStored: true,
    error: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

test("queued receipt names recipient and never claims completion", () => {
  const view = formatReceipt(data());
  assert.equal(view.title, "Routed to Reviewer");
  assert.equal(view.stateLabel, "Queued");
  assert.equal(view.targetActionLabel, "Open Reviewer");
  const all = [view.title, view.stateLabel, view.detail, view.footer ?? ""].join(" ");
  assert.doesNotMatch(all, /\bdone\b/i);
});

test("no receipt state is advertised that the server cannot emit", () => {
  assert.equal(DeliveryStateSchema.safeParse("accepted").success, false);
  assert.equal(ReceiptStateSchema.safeParse("accepted").success, false);
  assert.equal(ReceiptStateSchema.safeParse("pending").success, false);
  assert.deepEqual(ReceiptStateSchema.options, ["queued", "failed"]);
});

test("queued receipt surfaces an error that happened after delivery", () => {
  const view = formatReceipt(data({ state: "queued", error: "Routing outcome could not be saved" }));
  assert.match(view.detail, /could not be saved/);
});

test("failed receipt surfaces error and kept body", () => {
  const view = formatReceipt(
    data({ state: "failed", targetAgentId: null, targetName: null, error: "No agent" }),
  );
  assert.equal(view.stateLabel, "Failed");
  assert.match(view.detail, /No agent/);
  assert.match(view.footer ?? "", /kept/i);
  assert.equal(view.targetActionLabel, null);
});

test("failed receipt without a stored body does not promise a retry", () => {
  const view = formatReceipt(
    data({ state: "failed", bodyStored: false, error: "Routing record could not be saved" }),
  );
  assert.equal(view.footer, null);
});

test("preview collapses whitespace and truncates", () => {
  assert.equal(buildMessagePreview("a\n\n b"), "a b");
  assert.equal(buildMessagePreview("abcdef", 4), "abc…");
});

test("deep link uses host server id and agent id", () => {
  assert.equal(
    receiptDeepLink("host-1", "agent/2"),
    "paseo://h/host-1/agent/agent%2F2",
  );
});

test("live target state progresses Queued -> Working -> Idle without claiming completion", () => {
  const queued = data({ state: "queued" });
  const queuedView = deriveReceiptState(queued, null);
  assert.equal(queuedView.label, "Queued");

  const working = deriveReceiptState(queued, {
    status: "running",
    lastActivityAt: "2026-01-01T00:01:00.000Z",
  });
  assert.equal(working.label, "Working");

  const idle = deriveReceiptState(queued, {
    status: "idle",
    lastActivityAt: "2026-01-01T00:02:00.000Z",
  });
  assert.equal(idle.label, "Idle");

  const stillQueued = deriveReceiptState(queued, {
    status: "idle",
    lastActivityAt: "2025-12-31T23:59:00.000Z",
  });
  assert.equal(stillQueued.label, "Queued");

  for (const state of [queuedView, working, idle, stillQueued]) {
    assert.doesNotMatch(state.label, /done|answered|complete/i);
  }
});

test("live target errors are honest, and a failed receipt stays failed", () => {
  assert.equal(deriveReceiptState(data(), { status: "initializing" }).label, "Starting");
  assert.equal(deriveReceiptState(data(), { status: "error" }).label, "Error");
  assert.equal(deriveReceiptState(data(), { status: "closed" }).label, "Unreachable");
  assert.equal(
    deriveReceiptState(
      data({ state: "failed", error: "No agent" }),
      { status: "running", lastActivityAt: "2026-01-01T00:02:00.000Z" },
    ).label,
    "Failed",
  );
});

test("queued wording says the message will be delivered, not that it was", () => {
  const view = formatReceipt(data({ state: "queued" }));
  assert.match(view.footer ?? "", /will be delivered/);
  assert.doesNotMatch(view.footer ?? "", /^(?!.*will be).*delivered/i);
});
