import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Text, View } from "react-native";
import type { CardStatusTone } from "./footer-model";
import { textStyles } from "./text-styles";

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
  dotTone,
  theme,
  label,
  lit = false,
  filled = false,
  ringStyle = "solid",
  ringColor,
  size = 30,
}: {
  tone: CardStatusTone;
  dotTone?: CardStatusTone;
  theme: PluginChatFooterItemProps["theme"];
  label: string;
  lit?: boolean;
  filled?: boolean;
  ringStyle?: "solid" | "dashed";
  ringColor?: string;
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
        backgroundColor: filled
          ? theme.colors.foreground
          : lit
            ? theme.colors.accent
            : theme.colors.surface2,
        borderWidth: 2,
        borderStyle: ringStyle,
        borderColor: ringColor ?? (lit ? theme.colors.accent : theme.colors.border),
      }}
    >
      <Text
        style={{
          color: filled
            ? theme.colors.surface0
            : lit
              ? theme.colors.accentForeground
              : theme.colors.foreground,
          fontSize: Math.max(9, Math.round(size * 0.31)),
          fontWeight: lit || filled ? "800" : "700",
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
        <StatusDot tone={dotTone ?? tone} theme={theme} size={9} />
      </View>
    </View>
  );
}
