import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { registerRoomCommand, registerRoomPanel, ROOM_PANEL_ID } from "./room-contribution";

test("the client contribution registers the room panel and /room without throwing", async () => {
  let panel: { id: string; title: string; Component: unknown } | undefined;
  let command:
    | {
        name: string;
        context: string;
        onSubmit(context: {
          agent: { id: string };
          workspaceLayout: { open(input: { panelId: string; params?: Record<string, string> }): void };
        }): void;
      }
    | undefined;
  const client = {
    addAgentPanel: (contribution: { id: string; title: string; Component: unknown }) => {
      panel = contribution;
      return () => {};
    },
    addSlashCommand: (contribution: unknown) => {
      command = contribution as typeof command;
      return () => {};
    },
  } as unknown as PluginClientContext;

  const StubPanel = (() => null) as unknown as Parameters<typeof registerRoomPanel>[1];
  assert.doesNotThrow(() => registerRoomPanel(client, StubPanel));
  assert.doesNotThrow(() => registerRoomCommand(client));

  assert.equal(panel?.id, ROOM_PANEL_ID);
  assert.equal(panel?.title, "Room");
  assert.equal(panel?.Component, StubPanel);
  assert.equal(command?.name, "room");
  assert.equal(command?.context, "agent");

  const opened: Array<{ panelId: string; params?: Record<string, string> }> = [];
  command?.onSubmit({
    agent: { id: "a1" },
    workspaceLayout: {
      open: (input) => {
        opened.push(input);
      },
    },
  });
  assert.deepEqual(opened, [{ panelId: ROOM_PANEL_ID, params: { agentId: "a1" } }]);
});
