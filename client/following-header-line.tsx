import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { AliasAgent } from "../shared/resolve";
import type { FollowingTier } from "../shared/settings";
import {
  longPressNeedsAttentionLine,
  needsAttentionSummary,
} from "./following-row-model";
import { tierControlOptions } from "./footer-model";
import { textStyles } from "./text-styles";

export function FollowingTierControl({
  tier,
  onTierPress,
  theme,
}: {
  tier: FollowingTier;
  onTierPress(tier: FollowingTier): void;
  theme: PluginChatFooterItemProps["theme"];
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        padding: 2,
        borderRadius: 999,
        backgroundColor: theme.colors.surface2,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      {tierControlOptions(tier).map((item) => (
        <Pressable
          key={item.tier}
          onPress={() => onTierPress(item.tier)}
          style={{
            paddingVertical: 3,
            paddingHorizontal: 7,
            borderRadius: 999,
            backgroundColor: item.selected ? theme.colors.foreground : "transparent",
          }}
        >
          <Text
            style={{
              color: item.selected ? theme.colors.surface0 : theme.colors.foregroundMuted,
              fontSize: textStyles(theme).sizes.small,
              fontWeight: item.selected ? "700" : "500",
            }}
          >
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function FollowingHealthLine({
  agents,
  tier,
  onTierPress,
  onOpenAgent,
  theme,
}: {
  agents: readonly AliasAgent[];
  tier: FollowingTier;
  onTierPress(tier: FollowingTier): void;
  onOpenAgent(agentId: string): void;
  theme: PluginChatFooterItemProps["theme"];
}) {
  const attention = needsAttentionSummary(agents);
  return (
    <View
      style={{
        minHeight: 24,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={attention.label}
        onLongPress={() => {
          const action = longPressNeedsAttentionLine(attention);
          if (action.kind === "open-card") onOpenAgent(action.agentId);
        }}
        delayLongPress={450}
        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4 }}
      >
        <Icon
          name={attention.icon}
          size={11}
          color={
            attention.tone === "warning"
              ? theme.colors.statusWarning
              : theme.colors.foregroundMuted
          }
        />
        <Text
          numberOfLines={1}
          style={{
            color:
              attention.tone === "warning"
                ? theme.colors.statusWarning
                : theme.colors.foregroundMuted,
            fontSize: textStyles(theme).sizes.caption,
          }}
        >
          {attention.label}
        </Text>
      </Pressable>
      <FollowingTierControl tier={tier} onTierPress={onTierPress} theme={theme} />
    </View>
  );
}
