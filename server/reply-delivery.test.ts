import assert from "node:assert/strict";
import { test } from "node:test";
import { deliverReply } from "./reply-delivery";
import type { RoutingRecord } from "./store";

function record(): RoutingRecord {
  return {
    id: "r1",
    createdAt: "2026-01-01T00:00:00.000Z",
    currentAgentId: "me",
    workspaceId: "w1",
    hostId: "h1",
    alias: "target",
    targetAgentId: "target",
    targetName: "Target",
    targetWorkspaceId: null,
    targetWorkspaceName: null,
    message: "hello",
    messageLength: 5,
    deliveryState: "pending",
    error: null,
  };
}

test("send succeeds and the outcome persist fails: no retryable failure", async () => {
  const persisted: RoutingRecord[] = [];
  let sends = 0;
  let calls = 0;
  const result = await deliverReply(record(), {
    send: async () => {
      sends += 1;
    },
    persist: async (entry) => {
      calls += 1;
      if (calls === 1) persisted.push(entry);
      else throw new Error("disk full");
    },
  });
  assert.equal(sends, 1);
  assert.equal(result.ok, true);
  assert.equal(result.error, null);
  assert.match(result.warning ?? "", /disk full/);
  assert.equal(persisted[0].deliveryState, "pending");
});

test("a pending persist failure prevents the send", async () => {
  let sends = 0;
  const result = await deliverReply(record(), {
    send: async () => {
      sends += 1;
    },
    persist: async () => {
      throw new Error("disk full");
    },
  });
  assert.equal(sends, 0);
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /not sent/);
});

test("a send failure records the failed outcome", async () => {
  const persisted: RoutingRecord[] = [];
  const result = await deliverReply(record(), {
    send: async () => {
      throw new Error("offline");
    },
    persist: async (entry) => {
      persisted.push(entry);
    },
  });
  assert.equal(result.ok, false);
  assert.equal(persisted.at(-1)?.deliveryState, "failed");
  assert.equal(persisted.at(-1)?.error, "offline");
});
