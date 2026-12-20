import type {
  PluginChatFooterItemProps,
  PluginClientContext,
} from "@getpaseo/plugin/client";
import { useCallback } from "react";
import { RouteReceipt } from "./client/route-receipt";
import { registerToCommand } from "./client/command";
import { ToTargetPill } from "./client/route-target-pill";
import { FollowedAgentsFooter } from "./client/chat-footer-followed";
import { SettingsScreen } from "./client/settings-screen";
import { RECEIPT_KIND, RECEIPT_VERSION, ReceiptDataSchema } from "./shared/receipt";

export default function contribute(client: PluginClientContext) {
  registerToCommand(client);
  client.addComposerPillItem({
    id: "to-target",
    title: "Route to agent",
    Component: ToTargetPill,
  });
  if (typeof client.addChatFooterItem === "function") {
    const FooterWithAudio = (props: PluginChatFooterItemProps) => {
      const playAudio = useCallback(
        (source: { base64: string; mimeType: string }) => client.playAudio(source),
        [],
      );
      return <FollowedAgentsFooter {...props} playAudio={playAudio} />;
    };
    client.addChatFooterItem({ id: "followed-agents", Component: FooterWithAudio });
  }
  client.addSettingsScreen({
    id: "settings",
    title: "To Router",
    icon: "SlidersHorizontal",
    Component: SettingsScreen,
  });
  client.addTimelineRenderer({
    kind: RECEIPT_KIND,
    version: RECEIPT_VERSION,
    schema: ReceiptDataSchema,
    Component: RouteReceipt,
  });
  return () => {};
}
