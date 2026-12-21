import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { AliasAgent } from "../shared/resolve";
import type { FollowingTier } from "../shared/settings";
import { healthCountsFor, healthSegments } from "./following-row-model";
import { tierControlOptions } from "./footer-model";
import { textStyles } from "./text-styles";

function healthColor(
  kind: "idle" | "busy" | "issues",
  theme: PluginChatFooterItemProps["theme"],
): string {
  if (kind === "idle") return theme.colors.statusSuccess;
  if (kind === "busy") return theme.colors.accent;
  return theme.colors.statusDanger;
}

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
  theme,
}: {
  agents: readonly AliasAgent[];
  tier: FollowingTier;
  onTierPress(tier: FollowingTier): void;
  theme: PluginChatFooterItemProps["theme"];
}) {
  const segments = healthSegments(healthCountsFor(agents));
  return (
    <View
      style={{
        minHeight: 24,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
      }}
    >
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        {segments.map((segment) => (
          <View key={segment.kind} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: healthColor(segment.kind, theme),
              }}
            />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.caption }}>
              {segment.label}
            </Text>
          </View>
        ))}
      </View>
      <FollowingTierControl tier={tier} onTierPress={onTierPress} theme={theme} />
    </View>
  );
}
