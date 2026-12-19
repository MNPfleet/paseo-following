import type {
  ComponentType,
} from "react";
import type {
  PluginAgentPanelProps,
  PluginClientContext,
} from "@getpaseo/plugin/client";

export const ROOM_PANEL_ID = "room";

/** Registers the Room tab in workspace and explorer panel launchers. */
export function registerRoomPanel(
  client: PluginClientContext,
  Component: ComponentType<PluginAgentPanelProps>,
): void {
  client.addAgentPanel({
    id: ROOM_PANEL_ID,
    title: "Room",
    icon: "Users",
    locations: ["workspace", "explorer"],
    Component,
  });
}

/** Always-available entry point when the tab menu does not list the panel. */
export function registerRoomCommand(client: PluginClientContext): void {
  client.addSlashCommand({
    name: "room",
    description: "Open the agent room",
    argumentHint: "",
    context: "agent",
    onSubmit({ agent, workspaceLayout }) {
      workspaceLayout.open({ panelId: ROOM_PANEL_ID, params: { agentId: agent.id } });
    },
  });
}
