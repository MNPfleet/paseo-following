import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { formatReceipt, MAX_MESSAGE_CHARS, type ReceiptData } from "../shared/receipt";
import type { AliasAgent } from "../shared/resolve";
import { handleRoute, type RouteDeps } from "./route";
import {
  appendRoutingRecord,
  readRoutingRecords,
  resolveRoutingLogPath,
  type RoutingRecord,
} from "./store";

function makeDeps(overrides: Partial<RouteDeps> = {}) {
  const sent: Array<{ agentId: string; message: string }> = [];
  const receipts: Array<{ agentId: string; id: string; data: ReceiptData }> = [];
  const records: RoutingRecord[] = [];
  const events: string[] = [];
  const agents: AliasAgent[] = [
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
      events.push("send");
      sent.push({ agentId, message });
    },
    appendReceipt: async (agentId, receipt) => {
      receipts.push({ agentId, ...receipt });
    },
    persistRecord: async (record) => {
      events.push(`persist:${record.deliveryState}`);
      records.push(record);
    },
    now: () => "2026-01-01T00:00:00.000Z",
    randomId: () => "rec1",
    ...overrides,
  };
  return { deps, sent, receipts, records, events };
}

function record(overrides: Partial<RoutingRecord> = {}): RoutingRecord {
  return {
    id: "r1",
    createdAt: "2026-01-01T00:00:00.000Z",
    currentAgentId: "me",
    workspaceId: "w1",
    hostId: "h1",
    alias: "reviewer",
    targetAgentId: "a1",
    targetName: "Reviewer",
    targetWorkspaceId: null,
    targetWorkspaceName: null,
    message: "hello",
    messageLength: 5,
    deliveryState: "queued",
    error: null,
    ...overrides,
  };
}

test("routes with queued delivery, persists record, and appends receipt", async () => {
  const { deps, sent, receipts, records } = makeDeps();
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer check this" },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.equal(result.state, "queued");
  assert.equal(result.receiptAppended, true);
  assert.deepEqual(sent, [{ agentId: "a1", message: "check this" }]);
  assert.equal(records.length, 2);
  assert.equal(records[0].deliveryState, "pending");
  assert.equal(records[1].deliveryState, "queued");
  assert.equal(records[1].message, "check this");
  assert.equal(records[1].alias, "reviewer");
  assert.equal(records[1].targetAgentId, "a1");
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].agentId, "me");
  assert.equal(receipts[0].id, "paseo-following-rec1");
  assert.equal(receipts[0].data.state, "queued");
  assert.equal(receipts[0].data.bodyStored, true);
  assert.equal(receipts[0].data.targetAgentId, "a1");
  assert.equal(receipts[0].data.targetName, "Reviewer");
});

test("persists the pending record before sending, then the outcome under the same id", async () => {
  const { deps, records, events } = makeDeps();
  await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer hi" },
    deps,
  );
  assert.deepEqual(events, ["persist:pending", "send", "persist:queued"]);
  assert.equal(records[0].id, records[1].id);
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
  assert.equal(records[0].deliveryState, "pending");
  assert.equal(records[1].deliveryState, "failed");
  assert.equal(records[1].message, "text");
  assert.equal(receipts[0].data.state, "failed");
  assert.equal(receipts[0].data.bodyStored, true);
  assert.match(receipts[0].data.error ?? "", /queue unsupported/);
  assert.equal(receipts[0].data.targetAgentId, "a1");
  assert.match(formatReceipt(receipts[0].data).footer ?? "", /kept/i);
});

test("persist failure is not reported as a stored body and promises no retry", async () => {
  const { deps, sent, receipts } = makeDeps({
    persistRecord: async () => {
      throw new Error("disk full");
    },
  });
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer text" },
    deps,
  );
  assert.equal(result.status, "failed");
  assert.equal(result.state, "failed");
  assert.equal(sent.length, 0);
  assert.match(result.error ?? "", /disk full/);
  assert.equal(receipts[0].data.bodyStored, false);
  assert.equal(formatReceipt(receipts[0].data).footer, null);
});

test("a failed attempt whose pending record exists still offers a retry", async () => {
  const { deps, receipts } = makeDeps({
    send: async () => {
      throw new Error("offline");
    },
  });
  await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer text" },
    deps,
  );
  assert.equal(receipts[0].data.bodyStored, true);
  assert.match(formatReceipt(receipts[0].data).footer ?? "", /kept/i);
});

test("receipt append failure is reported in the result", async () => {
  const { deps } = makeDeps({
    appendReceipt: async () => {
      throw new Error("timeline offline");
    },
  });
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer hi" },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.equal(result.receiptAppended, false);
});

test("the caller is never a routing target", async () => {
  const { deps, sent, receipts } = makeDeps({
    listAgents: async () => [
      { id: "me", title: "Caller", labels: { alias: "me" }, status: "idle" },
    ],
  });
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "me note to self" },
    deps,
  );
  assert.equal(result.status, "failed");
  assert.equal(sent.length, 0);
  assert.match(result.error ?? "", /me/);
  assert.equal(receipts[0].data.targetAgentId, null);
});

test("the caller is excluded but another agent with the same alias still resolves", async () => {
  const { deps, sent } = makeDeps({
    listAgents: async () => [
      { id: "me", title: "Reviewer", labels: {}, status: "idle" },
      { id: "a2", title: "Reviewer", labels: {}, status: "idle" },
    ],
  });
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer hi" },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.deepEqual(sent, [{ agentId: "a2", message: "hi" }]);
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

test("a message at the limit is delivered and stored unchanged", async () => {
  const { deps, sent, records } = makeDeps();
  const message = "x".repeat(MAX_MESSAGE_CHARS);
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: `reviewer ${message}` },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.equal(sent[0].message.length, MAX_MESSAGE_CHARS);
  assert.equal(records[1].message.length, MAX_MESSAGE_CHARS);
});

test("a message over the limit is refused, never truncated", async () => {
  const { deps, sent, records, receipts } = makeDeps();
  const message = "x".repeat(MAX_MESSAGE_CHARS + 1);
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: `reviewer ${message}` },
    deps,
  );
  assert.equal(result.status, "failed");
  assert.equal(sent.length, 0);
  assert.equal(records.length, 0);
  assert.equal(receipts.length, 0);
  assert.match(result.error ?? "", new RegExp(String(MAX_MESSAGE_CHARS)));
  assert.match(result.error ?? "", /too long/i);
});

test("store appends JSONL, resolves PASEO_HOME, and reads the latest record per id", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "paseo-following-test-"));
  try {
    const logPath = resolveRoutingLogPath({ PASEO_HOME: dir }, "/home/unused");
    assert.equal(logPath, path.join(dir, "plugin-data", "paseo-following", "routing-records.jsonl"));
    assert.equal(resolveRoutingLogPath({}, "/home/u"), "/home/u/.paseo/plugin-data/paseo-following/routing-records.jsonl");

    const pending = record({ id: "r1", deliveryState: "pending", error: null });
    const outcome = record({ id: "r1", deliveryState: "queued", error: null });
    const other = record({ id: "r2", deliveryState: "failed", error: "boom" });
    await appendRoutingRecord(logPath, pending);
    await appendRoutingRecord(logPath, outcome);
    await appendRoutingRecord(logPath, other);

    assert.deepEqual(await readRoutingRecords(logPath), [outcome, other]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("cross-workspace fallback routes and the receipt names the other workspace", async () => {
  const { deps, sent, receipts } = makeDeps({
    listAgents: async () => [
      { id: "here", title: "Builder", labels: {}, status: "idle", workspaceId: "w1", workspaceName: "Alpha" },
      { id: "there", title: "Ellis", labels: {}, status: "idle", workspaceId: "w2", workspaceName: "Beta" },
    ],
  });
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "ellis hello" },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.deepEqual(sent, [{ agentId: "there", message: "hello" }]);
  assert.equal(receipts[0].data.targetWorkspaceName, "Beta");
  assert.match(formatReceipt(receipts[0].data).title, /Beta/);
});

test("a picker selection routes /to <message> without an alias", async () => {
  const { deps, sent, receipts } = makeDeps({
    listAgents: async () => [
      { id: "here", title: "Builder", labels: {}, status: "idle", workspaceId: "w1", workspaceName: "Alpha" },
      { id: "there", title: "Ellis", labels: {}, status: "idle", workspaceId: "w2", workspaceName: "Beta" },
    ],
  });
  const result = await handleRoute(
    {
      currentAgentId: "me",
      workspaceId: "w1",
      hostId: "h1",
      args: "a message with spaces",
      selectedTargetId: "there",
    },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.deepEqual(sent, [{ agentId: "there", message: "a message with spaces" }]);
  assert.equal(receipts[0].data.targetName, "Ellis");
  assert.equal(receipts[0].data.targetWorkspaceName, "Beta");
});

test("a selected target is authoritative over a first-token alias", async () => {
  const { deps, sent } = makeDeps({
    listAgents: async () => [
      { id: "a1", title: "Canvas", labels: {}, status: "idle", workspaceId: "w1", workspaceName: "Alpha" },
      { id: "a2", title: "Ellis", labels: {}, status: "idle", workspaceId: "w2", workspaceName: "Beta" },
    ],
  });
  const result = await handleRoute(
    {
      currentAgentId: "me",
      workspaceId: "w1",
      hostId: "h1",
      args: "can you fix the login test",
      selectedTargetId: "a2",
    },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.deepEqual(sent, [{ agentId: "a2", message: "can you fix the login test" }]);
});

test("a selected target is not aborted by an ambiguous first token", async () => {
  const { deps, sent } = makeDeps({
    listAgents: async () => [
      { id: "a1", title: "Rev One", labels: {}, status: "idle", workspaceId: "w1" },
      { id: "a2", title: "Rev Two", labels: {}, status: "idle", workspaceId: "w1" },
      { id: "a3", title: "Ellis", labels: {}, status: "idle", workspaceId: "w1" },
    ],
  });
  const result = await handleRoute(
    {
      currentAgentId: "me",
      workspaceId: "w1",
      hostId: "h1",
      args: "rev please check",
      selectedTargetId: "a3",
    },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.deepEqual(sent, [{ agentId: "a3", message: "rev please check" }]);
});

test("a stale picker selection fails with a picker hint", async () => {
  const { deps, sent, receipts } = makeDeps();
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "hello", selectedTargetId: "gone" },
    deps,
  );
  assert.equal(result.status, "failed");
  assert.equal(sent.length, 0);
  assert.match(result.error ?? "", /no longer available/);
  assert.match(result.error ?? "", /picker/);
  assert.equal(receipts[0].data.state, "failed");
});


test("the receipt records the target's workspace even when it is the current one", async () => {
  const { deps, receipts } = makeDeps({
    listAgents: async () => [
      { id: "a1", title: "Reviewer", labels: {}, status: "idle", workspaceId: "w1", workspaceName: "Alpha" },
    ],
  });
  await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer hi" },
    deps,
  );
  assert.equal(receipts[0].data.targetWorkspaceName, "Alpha");
  assert.match(formatReceipt(receipts[0].data).title, /Alpha/);
});

test("an outcome persist failure after delivery is reported as queued, not failed", async () => {
  let writes = 0;
  const { deps } = makeDeps({
    persistRecord: async () => {
      writes += 1;
      if (writes > 1) throw new Error("disk full");
    },
  });
  const result = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer hi" },
    deps,
  );
  assert.equal(result.status, "routed");
  assert.equal(result.state, "queued");
  assert.match(result.error ?? "", /disk full/);
});
