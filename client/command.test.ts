import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import type { RouteResult } from "../shared/receipt";
import { registerToCommand } from "./command";

function result(overrides: Partial<RouteResult> = {}): RouteResult {
  return {
    status: "failed",
    state: "failed",
    recordId: "rec1",
    targetAgentId: "a1",
    targetName: "Reviewer",
    error: null,
    receiptAppended: true,
    ...overrides,
  };
}

function captureSubmit() {
  const rpcCalls: unknown[] = [];
  let rpcResult: RouteResult = result();
  let onSubmit: ((context: unknown) => Promise<void>) | undefined;

  const client = {
    addSlashCommand: (contribution: {
      onSubmit: (context: unknown) => Promise<void>;
    }) => {
      onSubmit = contribution.onSubmit;
      return () => {};
    },
  } as unknown as PluginClientContext;
  registerToCommand(client);
  assert.ok(onSubmit);

  const submit = async (args: string) =>
    onSubmit!({
      args,
      rpc: async (_contract: unknown, input: unknown) => {
        rpcCalls.push(input);
        return rpcResult;
      },
      agent: { id: "me" },
      workspace: { id: "w1", hostId: "h1" },
    });

  return {
    submit,
    rpcCalls,
    setResult(next: RouteResult) {
      rpcResult = next;
    },
  };
}

test("surfaces a non-usage routing failure as a command error", async () => {
  const { submit, setResult } = captureSubmit();
  setResult(
    result({
      error: 'No active agent matches alias "ghost" in this workspace.',
      receiptAppended: true,
    }),
  );
  await assert.rejects(submit("ghost hi"), /No active agent matches alias "ghost"/);
});

test("surfaces ambiguous, archived, unreachable, and delivery failures", async () => {
  const messages = [
    'Alias "rev" is ambiguous; matches: Rev (a1), rev (a2).',
    'Agent "old" is archived (Old (a3)).',
    'Agent "down" (Down) is unreachable right now.',
    "Delivery to Reviewer failed: queue unsupported by host",
  ];
  for (const message of messages) {
    const { submit, setResult } = captureSubmit();
    setResult(result({ error: message, receiptAppended: true }));
    await assert.rejects(submit("target hi"), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, message);
      return true;
    });
  }
});

test("keeps a usage error unchanged", async () => {
  const { submit } = captureSubmit();
  await assert.rejects(submit("reviewer"), /^Error: Usage: \/to <alias> <message>$/);
});

test("keeps a server usage error unchanged", async () => {
  const { submit, setResult } = captureSubmit();
  setResult(
    result({
      error: "Usage: /to <alias> <message>",
      usage: true,
      recordId: null,
      targetAgentId: null,
      targetName: null,
      receiptAppended: null,
    }),
  );
  await assert.rejects(submit("reviewer hi"), /^Error: Usage: \/to <alias> <message>$/);
});

test("says the timeline receipt was not shown when its append failed", async () => {
  const { submit, setResult } = captureSubmit();
  setResult(result({ error: "Delivery failed", receiptAppended: false }));
  await assert.rejects(submit("reviewer hi"), /timeline receipt was not shown/);
});

test("reports a missing receipt even when routing itself succeeded", async () => {
  const { submit, setResult } = captureSubmit();
  setResult(result({ status: "routed", state: "queued", error: null, receiptAppended: false }));
  await assert.rejects(submit("reviewer hi"), /timeline receipt was not shown/);
});

test("a successful route resolves without an error", async () => {
  const { submit, setResult, rpcCalls } = captureSubmit();
  setResult(result({ status: "routed", state: "queued", error: null, receiptAppended: true }));
  await submit("reviewer hi");
  assert.equal(rpcCalls.length, 1);
  assert.deepEqual(rpcCalls[0], {
    currentAgentId: "me",
    workspaceId: "w1",
    hostId: "h1",
    args: "reviewer hi",
    selectedTargetId: null,
  });
});

test("a queued message with a record-save warning does not invite a resend", async () => {
  const { submit, setResult } = captureSubmit();
  setResult(
    result({
      status: "routed",
      state: "queued",
      error: "Routing outcome could not be saved: disk full",
      receiptAppended: true,
    }),
  );
  await submit("reviewer hi");
});
