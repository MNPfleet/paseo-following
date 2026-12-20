import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useAgent } from "@getpaseo/plugin/client";
import { memo } from "react";
import { Pressable, Text } from "react-native";
import type { AliasAgent } from "../shared/resolve";
import type { FollowingTier } from "../shared/settings";
import {
  agentInitials,
  avatarRingFor,
  cardToneForRing,
  chipDotTone,
  hasUnreadReply,
  latestAgentReplyTimestamp,
  mapAgentStatus,
  ringToneForAgent,
  type CardStatusTone,
} from "./footer-model";
import { StatusAvatar, toneColor } from "./status-avatar";
import { useTimelineTail } from "./use-timeline-tail";
import { textStyles } from "./text-styles";

function dotTone(tone: ReturnType<typeof chipDotTone>): CardStatusTone {
  if (tone === "attention") return "warning";
  if (tone === "working") return "active";
  if (tone === "error") return "danger";
  return "muted";
}

export const FollowedAgentChip = memo(function FollowedAgentChip({
  agent,
  currentWorkspaceId,
  tier,
  open,
  lastSeen,
  theme,
  onPress,
  onLongPress,
  onSeen,
  compact = false,
}: {
  agent: AliasAgent;
  currentWorkspaceId: string;
  tier: FollowingTier;
  open: boolean;
  lastSeen: string | null;
  theme: PluginChatFooterItemProps["theme"];
  onPress(agentId: string): void;
  onLongPress(agentId: string): void;
  onSeen(agentId: string, timestamp: string): void;
  compact?: boolean;
}) {
  const live = useAgent(agent.id, (snapshot) => ({
    status: snapshot.status,
    requiresAttention: snapshot.requiresAttention,
    lastActivityAt: snapshot.lastActivityAt,
  }));
  const { entries } = useTimelineTail(agent.id);
  const name = agent.title?.trim() || agent.id;
  const status = mapAgentStatus(live ?? agent);
  const unread = hasUnreadReply(entries, lastSeen, name);
  const ringTone = ringToneForAgent(live ?? agent);

  return (
    <Pressable
      accessibilityLabel={`${name}${unread ? ", new reply" : ""}${status.label === "Needs attention" ? ", needs attention" : ""}`}
      onPress={() => {
        const latest = latestAgentReplyTimestamp(entries, name);
        if (latest && unread) onSeen(agent.id, latest);
        onPress(agent.id);
      }}
      onLongPress={() => onLongPress(agent.id)}
      delayLongPress={450}
      style={{ width: compact ? 32 : 68, alignItems: "center", gap: 2 }}
    >
      <StatusAvatar
        tone={status.tone}
        dotTone={compact ? (unread ? "active" : cardToneForRing(ringTone)) : dotTone(chipDotTone(live ?? agent))}
        theme={theme}
        label={compact ? agentInitials(name).slice(0, 1) : agentInitials(name)}
        lit={unread}
        filled={open}
        ringStyle={avatarRingFor(agent, currentWorkspaceId, tier)}
        ringColor={compact ? toneColor(cardToneForRing(ringTone), theme.colors) : undefined}
        size={compact ? 30 : 44}
      />
      {compact ? null : (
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
      )}
    </Pressable>
  );
});
