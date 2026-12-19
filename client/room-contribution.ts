import type { ComponentType } from "react";
import type {
  PluginClientContext,
  PluginScreenProps,
  PluginSidebarItemProps,
} from "@getpaseo/plugin/client";

export const ROOM_SCREEN_ID = "rooms";

/** Registers the standalone Rooms screen and its sidebar entry. */
export function registerRoomsScreen(
  client: PluginClientContext,
  Screen: ComponentType<PluginScreenProps>,
  SidebarItem: ComponentType<PluginSidebarItemProps>,
): void {
  client.addScreen({ id: ROOM_SCREEN_ID, title: "Rooms", Component: Screen });
  client.addSidebarHeaderItem({ id: ROOM_SCREEN_ID, title: "Rooms", Component: SidebarItem });
}

/** Always-available shortcut to the same standalone screen. */
export function registerRoomCommand(client: PluginClientContext): void {
  client.addSlashCommand({
    name: "room",
    description: "Open the rooms screen",
    argumentHint: "",
    context: "agent",
    onSubmit({ openScreen }) {
      openScreen({ screenId: ROOM_SCREEN_ID });
    },
  });
}
