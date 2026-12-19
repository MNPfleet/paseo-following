import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import {
  registerRoomCommand,
  registerRoomsScreen,
  ROOM_SCREEN_ID,
} from "./room-contribution";

test("the client contribution registers the Rooms screen, sidebar item, and /room", async () => {
  let screen: { id: string; title: string; Component: unknown } | undefined;
  let sidebar: { id: string; title: string; Component: unknown } | undefined;
  let command:
    | {
        name: string;
        context: string;
        onSubmit(context: { openScreen(input: { screenId: string }): void }): void;
      }
    | undefined;
  const client = {
    addScreen: (contribution: { id: string; title: string; Component: unknown }) => {
      screen = contribution;
      return () => {};
    },
    addSidebarHeaderItem: (contribution: { id: string; title: string; Component: unknown }) => {
      sidebar = contribution;
      return () => {};
    },
    addSlashCommand: (contribution: unknown) => {
      command = contribution as typeof command;
      return () => {};
    },
  } as unknown as PluginClientContext;

  const StubScreen = (() => null) as unknown as Parameters<typeof registerRoomsScreen>[1];
  const StubSidebar = (() => null) as unknown as Parameters<typeof registerRoomsScreen>[2];
  assert.doesNotThrow(() => registerRoomsScreen(client, StubScreen, StubSidebar));
  assert.doesNotThrow(() => registerRoomCommand(client));

  assert.equal(screen?.id, ROOM_SCREEN_ID);
  assert.equal(screen?.title, "Rooms");
  assert.equal(screen?.Component, StubScreen);
  assert.equal(sidebar?.id, ROOM_SCREEN_ID);
  assert.equal(sidebar?.title, "Rooms");
  assert.equal(sidebar?.Component, StubSidebar);
  assert.equal(command?.name, "room");
  assert.equal(command?.context, "agent");

  const opened: Array<{ screenId: string }> = [];
  command?.onSubmit({ openScreen: (input) => opened.push(input) });
  assert.deepEqual(opened, [{ screenId: ROOM_SCREEN_ID }]);
});
