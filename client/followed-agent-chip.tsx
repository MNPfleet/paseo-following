import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useAgent } from "@getpaseo/plugin/client";
import { Pressable } from "react-native";
import type { AliasAgent } from "../shared/resolve";
import {
  hasUnreadReply,
  latestAgentReplyTimestamp,
  mapAgentStatus,
} from "./footer-model";
import { StatusAvatar } from "./status-avatar";
import { useTimelineTail } from "./use-timeline-tail";

export function FollowedAgentChip({
  agent,
  lastSeen,
  theme,
  onPress,
  onLongPress,
  onSeen,
}: {
  agent: AliasAgent;
  lastSeen: string | null;
  theme: PluginChatFooterItemProps["theme"];
  onPress(): void;
  onLongPress(): void;
  onSeen(timestamp: string): void;
}) {
  const live = useAgent(agent.id, (snapshot) => ({
    status: snapshot.status,
    requiresAttention: snapshot.requiresAttention,
    lastActivityAt: snapshot.lastActivityAt,
  }));
  const { entries } = useTimelineTail(agent.id, 10);
  const name = agent.title?.trim() || agent.id;
  const status = mapAgentStatus(live ?? agent);
  const unread = hasUnreadReply(entries, lastSeen, name);
  const initial = (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();

  return (
    <Pressable
      accessibilityLabel={`${name}${unread ? ", new reply" : ""}${status.label === "Needs attention" ? ", needs attention" : ""}`}
      onPress={() => {
        const latest = latestAgentReplyTimestamp(entries, name);
        if (latest && unread) onSeen(latest);
        onPress();
      }}
      onLongPress={onLongPress}
      delayLongPress={450}
      style={{ alignItems: "center" }}
    >
      <StatusAvatar
        tone={status.tone}
        theme={theme}
        label={initial}
        lit={unread}
      />
    </Pressable>
  );
}

