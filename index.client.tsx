import type { PluginClientContext } from "@getpaseo/plugin/client";
import { RouteReceipt } from "./client/route-receipt";
import { registerToCommand } from "./client/command";
import { ToTargetPill } from "./client/route-target-pill";
import { RoomsScreen, RoomsSidebarItem } from "./client/room-screen";
import { FollowedAgentsFooter } from "./client/chat-footer-followed";
import { registerRoomCommand, registerRoomsScreen } from "./client/room-contribution";
import { RECEIPT_KIND, RECEIPT_VERSION, ReceiptDataSchema } from "./shared/receipt";

export default function contribute(client: PluginClientContext) {
  registerToCommand(client);
  client.addComposerPillItem({
    id: "to-target",
    title: "Route to agent",
    Component: ToTargetPill,
  });
  registerRoomsScreen(client, RoomsScreen, RoomsSidebarItem);
  registerRoomCommand(client);
  if (typeof client.addChatFooterItem === "function") {
    client.addChatFooterItem({ id: "followed-agents", Component: FollowedAgentsFooter });
  }
  client.addTimelineRenderer({
    kind: RECEIPT_KIND,
    version: RECEIPT_VERSION,
    schema: ReceiptDataSchema,
    Component: RouteReceipt,
  });
  return () => {};
}
