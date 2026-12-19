import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Text, View } from "react-native";
import type { CardStatusTone } from "./footer-model";

export function toneColor(
  tone: CardStatusTone,
  colors: PluginChatFooterItemProps["theme"]["colors"],
): string {
  switch (tone) {
    case "active":
      return colors.accent;
    case "success":
      return colors.statusSuccess;
    case "warning":
      return colors.statusWarning;
    case "danger":
      return colors.statusDanger;
    default:
      return colors.foregroundMuted;
  }
}

export function StatusDot({
  tone,
  theme,
  size = 8,
}: {
  tone: CardStatusTone;
  theme: PluginChatFooterItemProps["theme"];
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: toneColor(tone, theme.colors),
      }}
    />
  );
}

/** A compact avatar with the agent's status dot, lit when it has something new. */
export function StatusAvatar({
  tone,
  theme,
  label,
  lit = false,
  size = 30,
}: {
  tone: CardStatusTone;
  theme: PluginChatFooterItemProps["theme"];
  label: string;
  lit?: boolean;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: lit ? theme.colors.accent : theme.colors.surface2,
        borderWidth: lit ? 2 : 1,
        borderColor: lit ? theme.colors.accent : theme.colors.border,
      }}
    >
      <Text
        style={{
          color: lit ? theme.colors.accentForeground : theme.colors.foreground,
          fontSize: Math.max(9, Math.round(size * 0.37)),
          fontWeight: lit ? "800" : "700",
        }}
      >
        {label}
      </Text>
      <View
        style={{
          position: "absolute",
          right: -1,
          bottom: -1,
          padding: 1,
          borderRadius: 6,
          backgroundColor: theme.colors.surface0,
        }}
      >
        <StatusDot tone={tone} theme={theme} size={9} />
      </View>
    </View>
  );
}
