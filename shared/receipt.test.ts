import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildMessagePreview,
  formatReceipt,
  receiptDeepLink,
  type ReceiptData,
} from "./receipt";

function data(overrides: Partial<ReceiptData> = {}): ReceiptData {
  return {
    recordId: "r1",
    alias: "reviewer",
    state: "queued",
    targetAgentId: "a1",
    targetName: "Reviewer",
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

test("accepted receipt uses Accepted state", () => {
  assert.equal(formatReceipt(data({ state: "accepted" })).stateLabel, "Accepted");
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
