import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { ReceiptData } from "../shared/receipt";
import { handleRoute, type RouteDeps } from "./route";
import {
  appendRoutingRecord,
  capStoredBody,
  readRoutingRecords,
  resolveRoutingLogPath,
  type RoutingRecord,
} from "./store";

function makeDeps(overrides: Partial<RouteDeps> = {}) {
  const sent: Array<{ agentId: string; message: string }> = [];
  const receipts: Array<{ agentId: string; id: string; data: ReceiptData }> = [];
  const records: RoutingRecord[] = [];
  const agents = [
    {
      id: "a1",
      title: "Reviewer",
      labels: {},
      status: "idle",
      archivedAt: null,
      providerUnavailable: false,
    },
  ];
  const deps: RouteDeps = {
    listAgents: async () => agents,
    send: async (agentId, message) => {
      sent.push({ agentId, message });
    },
    appendReceipt: async (agentId, receipt) => {
      receipts.push({ agentId, ...receipt });
    },
    persistRecord: async (record) => {
      records.push(record);
    },
    now: () => "2026-01-01T00:00:00.000Z",
    randomId: () => "rec1",
    ...overrides,
  };
  return { deps, sent, receipts, records };
}

test("routes with queued delivery, persists record, and appends receipt", async () => {
  const { deps, sent, receipts, records } = makeDeps();
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer check this" },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.equal(result.state, "queued");
  assert.deepEqual(sent, [{ agentId: "a1", message: "check this" }]);
  assert.equal(records.length, 1);
  assert.equal(records[0].deliveryState, "queued");
  assert.equal(records[0].message, "check this");
  assert.equal(records[0].alias, "reviewer");
  assert.equal(records[0].targetAgentId, "a1");
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].agentId, "me");
  assert.equal(receipts[0].id, "to-router-rec1");
  assert.equal(receipts[0].data.state, "queued");
  assert.equal(receipts[0].data.targetAgentId, "a1");
  assert.equal(receipts[0].data.targetName, "Reviewer");
});

test("delivery failure records failed state, keeps body, and says failed in receipt", async () => {
  const { deps, receipts, records } = makeDeps({
    send: async () => {
      throw new Error("queue unsupported by host");
    },
  });
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer text" },
    deps,
  );
  assert.equal(result.status, "failed");
  assert.equal(result.state, "failed");
  assert.match(result.error ?? "", /queue unsupported/);
  assert.equal(records[0].deliveryState, "failed");
  assert.equal(records[0].message, "text");
  assert.equal(receipts[0].data.state, "failed");
  assert.match(receipts[0].data.error ?? "", /queue unsupported/);
  assert.equal(receipts[0].data.targetAgentId, "a1");
});

test("unknown alias fails without sending and records the message", async () => {
  const { deps, sent, receipts, records } = makeDeps();
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "ghost hi" },
    deps,
  );
  assert.equal(result.status, "failed");
  assert.equal(sent.length, 0);
  assert.match(result.error ?? "", /ghost/);
  assert.equal(records[0].deliveryState, "failed");
  assert.equal(records[0].message, "hi");
  assert.equal(receipts[0].data.state, "failed");
  assert.equal(receipts[0].data.targetAgentId, null);
});

test("ambiguous alias lists candidates", async () => {
  const { deps, sent, receipts } = makeDeps({
    listAgents: async () => [
      { id: "a1", title: "Rev", labels: {}, status: "idle" },
      { id: "a2", title: "rev", labels: {}, status: "idle" },
    ],
  });
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "rev go" },
    deps,
  );
  assert.equal(result.status, "failed");
  assert.equal(sent.length, 0);
  assert.match(result.error ?? "", /ambiguous/i);
  assert.match(result.error ?? "", /a1/);
  assert.equal(receipts[0].data.state, "failed");
});

test("usage error returns usage without writing a receipt", async () => {
  const { deps, sent, receipts, records } = makeDeps();
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer" },
    deps,
  );
  assert.equal(result.status, "failed");
  assert.equal(result.usage, true);
  assert.equal(sent.length, 0);
  assert.equal(receipts.length, 0);
  assert.equal(records.length, 0);
});

test("store caps body, appends JSONL, and resolves PASEO_HOME", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "to-router-test-"));
  try {
    const logPath = resolveRoutingLogPath({ PASEO_HOME: dir }, "/home/unused");
    assert.equal(logPath, path.join(dir, "plugin-data", "to-router", "routing-records.jsonl"));
    assert.equal(resolveRoutingLogPath({}, "/home/u"), "/home/u/.paseo/plugin-data/to-router/routing-records.jsonl");
    const capped = capStoredBody("x".repeat(10), 4);
    assert.deepEqual(capped, { message: "xxxx", bodyTruncated: true });
    const record: RoutingRecord = {
      id: "r1",
      createdAt: "2026-01-01T00:00:00.000Z",
      currentAgentId: "me",
      workspaceId: "w1",
      hostId: "h1",
      alias: "reviewer",
      targetAgentId: "a1",
      targetName: "Reviewer",
      message: capped.message,
      messageLength: 10,
      bodyTruncated: capped.bodyTruncated,
      deliveryState: "failed",
      error: "boom",
    };
    await appendRoutingRecord(logPath, record);
    const raw = await readFile(logPath, "utf8");
    assert.equal(raw.trim().split("\n").length, 1);
    assert.deepEqual(await readRoutingRecords(logPath), [record]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
