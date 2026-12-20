import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useAgent } from "@getpaseo/plugin/client";
import { Pressable, Text } from "react-native";
import type { AliasAgent } from "../shared/resolve";
import type { FollowingTier } from "../shared/settings";
import {
  agentInitials,
  avatarRingFor,
  chipDotTone,
  hasUnreadReply,
  latestAgentReplyTimestamp,
  mapAgentStatus,
  type CardStatusTone,
} from "./footer-model";
import { StatusAvatar } from "./status-avatar";
import { useTimelineTail } from "./use-timeline-tail";
import { textStyles } from "./text-styles";

function dotTone(tone: ReturnType<typeof chipDotTone>): CardStatusTone {
  if (tone === "attention") return "warning";
  if (tone === "working") return "active";
  if (tone === "error") return "danger";
  return "muted";
}

export function FollowedAgentChip({
  agent,
  currentWorkspaceId,
  tier,
  open,
  lastSeen,
  theme,
  onPress,
  onLongPress,
  onSeen,
}: {
  agent: AliasAgent;
  currentWorkspaceId: string;
  tier: FollowingTier;
  open: boolean;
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
      style={{ width: 68, alignItems: "center", gap: 2 }}
    >
      <StatusAvatar
        tone={status.tone}
        dotTone={dotTone(chipDotTone(live ?? agent))}
        theme={theme}
        label={agentInitials(name)}
        lit={unread}
        filled={open}
        ringStyle={avatarRingFor(agent, currentWorkspaceId, tier)}
        size={44}
      />
      <Text
        numberOfLines={2}
        style={{
          color: open ? theme.colors.foreground : theme.colors.foregroundMuted,
          fontSize: textStyles(theme).sizes.small,
          textAlign: "center",
        }}
      >
        {name}
      </Text>
    </Pressable>
  );
}
