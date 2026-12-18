import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { PluginHandlerContext, PluginServerContext } from "@getpaseo/plugin/server";
import type { RouteResult } from "../shared/receipt";
import { contribute } from "./entry";
import { readRoutingRecords, resolveRoutingLogPath } from "./store";

type Handler = (input: unknown, context: PluginHandlerContext) => Promise<unknown>;

test("entry wires the real SDK list/send/timeline calls into the route handler", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "to-router-entry-"));
  const previousHome = process.env.PASEO_HOME;
  process.env.PASEO_HOME = dir;
  try {
    const captured = new Map<string, Handler>();
    const registeredSettings: Array<{ id: string }> = [];
    const server = {
      handle: (contract: { name?: string }, handler: Handler) => {
        if (contract.name) captured.set(contract.name, handler);
      },
      registerSettings: (definition: { id: string }) => {
        registeredSettings.push(definition);
        return {
          read: async () => ({ status: "ready", revision: "r1", values: {} }),
          subscribe: () => () => {},
        };
      },
    } as unknown as PluginServerContext;
    contribute(server);
    const routeHandler = captured.get("to.route");
    assert.ok(routeHandler);
    assert.ok(captured.has("room.list"));
    assert.ok(captured.has("room.save"));
    assert.ok(captured.has("room.delete"));
    assert.equal(registeredSettings[0]?.id, "to-router-picker");

    const listCalls: unknown[] = [];
    const workspaceListCalls: unknown[] = [];
    const sends: Array<{ agentId: string; message: string; options: unknown }> = [];
    const appends: unknown[] = [];
    const paseo = {
      agents: {
        list: async (options: unknown) => {
          listCalls.push(options);
          return {
            entries: [
              {
                agent: {
                  id: "a1",
                  title: "Reviewer",
                  labels: { alias: "rev" },
                  status: "idle",
                  archivedAt: null,
                  workspaceId: "w1",
                },
              },
            ],
          };
        },
        ref: (agentId: string) => ({
          send: async (message: string, options: unknown) => {
            sends.push({ agentId, message, options });
          },
          timeline: {
            append: async (item: unknown) => {
              appends.push(item);
            },
          },
        }),
      },
      workspaces: {
        list: async (options: unknown) => {
          workspaceListCalls.push(options);
          return { entries: [{ id: "w1", name: "Alpha" }] };
        },
      },
    } as unknown as PluginHandlerContext["paseo"];

    const outcome = (await routeHandler(
      { currentAgentId: "me", workspaceId: "w1", hostId: "h1", args: "rev hello there" },
      { paseo },
    )) as RouteResult;

    assert.equal(outcome.status, "routed");
    assert.equal(outcome.state, "queued");
    assert.equal(outcome.receiptAppended, true);
    assert.deepEqual(listCalls, [
      { filter: { includeArchived: true, includeBackground: true } },
    ]);
    assert.deepEqual(workspaceListCalls, [undefined]);
    assert.deepEqual(sends, [
      { agentId: "a1", message: "hello there", options: { activeTurnBehavior: "queue" } },
    ]);
    assert.equal(appends.length, 1);
    const receipt = appends[0] as {
      type: string;
      id: string;
      kind: string;
      version: number;
      data: { state: string; targetAgentId: string; bodyStored: boolean };
    };
    assert.equal(receipt.type, "plugin");
    assert.equal(receipt.id, `to-router-${outcome.recordId}`);
    assert.equal(receipt.kind, "to-route-receipt");
    assert.equal(receipt.version, 1);
    assert.equal(receipt.data.state, "queued");
    assert.equal(receipt.data.targetAgentId, "a1");
    assert.equal(receipt.data.bodyStored, true);

    const records = await readRoutingRecords(resolveRoutingLogPath({ PASEO_HOME: dir }));
    assert.equal(records.length, 1);
    assert.equal(records[0].id, outcome.recordId);
    assert.equal(records[0].deliveryState, "queued");
    assert.equal(records[0].message, "hello there");
    assert.equal(records[0].targetWorkspaceId, "w1");
    assert.equal(records[0].targetWorkspaceName, "Alpha");
  } finally {
    if (previousHome === undefined) delete process.env.PASEO_HOME;
    else process.env.PASEO_HOME = previousHome;
    await rm(dir, { recursive: true, force: true });
  }
});
