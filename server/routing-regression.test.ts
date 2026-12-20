import assert from "node:assert/strict";
import { test } from "node:test";
import { agent } from "../test/agents";
import { handleRoute, type RouteDeps } from "./route";

test("routing: pending record before send and 4000-char refusal", async () => {
  const events: string[] = [];
  const sent: string[] = [];
  const deps: RouteDeps = {
    listAgents: async () => [agent({ id: "a1", title: "Reviewer", workspaceId: "w1" })],
    send: async (_agentId, message) => {
      events.push("send");
      sent.push(message);
    },
    appendReceipt: async () => {},
    persistRecord: async (record) => {
      events.push(`persist:${record.deliveryState}`);
    },
    now: () => "2026-01-01T00:00:00.000Z",
    randomId: () => "r1",
  };

  const routed = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "reviewer hi" },
    deps,
  );
  assert.equal(routed.status, "routed");
  assert.deepEqual(events, ["persist:pending", "send", "persist:queued"]);
  assert.deepEqual(sent, ["hi"]);

  const tooLong = await handleRoute(
    { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: `reviewer ${"x".repeat(4001)}` },
    deps,
  );
  assert.equal(tooLong.status, "failed");
  assert.match(tooLong.error ?? "", /4000/);
  assert.equal(sent.length, 1);
});
