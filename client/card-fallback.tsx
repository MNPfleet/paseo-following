import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Pressable, Text, View } from "react-native";
import { cardFallbackState } from "./footer-model";
import { StatusDot } from "./status-avatar";
import { textStyles } from "./text-styles";

export function CardFallback({
  agentName,
  theme,
  onClose,
}: {
  agentName: string;
  theme: PluginChatFooterItemProps["theme"];
  onClose(): void;
}) {
  const fallback = cardFallbackState(agentName);
  const type = textStyles(theme);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Pressable accessibilityLabel="Close card" onPress={onClose} hitSlop={8}>
        <StatusDot tone="muted" theme={theme} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={type.bodyStrong} numberOfLines={1}>
          {fallback.agentName}
        </Text>
        <Text style={type.mutedSmall}>{fallback.message}</Text>
      </View>
    </View>
  );
}
