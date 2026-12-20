import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";

type Theme = PluginChatFooterItemProps["theme"];

/**
 * The one place typography is invented. Components take sizes and standard
 * styles from here so the plugin follows Paseo's theme on every surface.
 */
export function textStyles(theme: Theme) {
  const foreground = theme.colors.foreground;
  const muted = theme.colors.foregroundMuted;
  const sizes = {
    micro: 8,
    tiny: 9,
    small: 10,
    caption: 11,
    body: 12,
    bodyLarge: 13,
    subtitle: 14,
    title: 16,
    screenTitle: 18,
  } as const;
  return {
    sizes,
    screenTitle: { color: foreground, fontSize: sizes.screenTitle, fontWeight: "700" as const },
    title: { color: foreground, fontSize: sizes.title, fontWeight: "700" as const },
    subtitle: { color: foreground, fontSize: sizes.subtitle, fontWeight: "600" as const },
    body: { color: foreground, fontSize: sizes.body },
    bodyStrong: { color: foreground, fontSize: sizes.body, fontWeight: "700" as const },
    bodyLarge: { color: foreground, fontSize: sizes.bodyLarge },
    muted: { color: muted, fontSize: sizes.caption },
    mutedSmall: { color: muted, fontSize: sizes.small },
    sectionTitle: { color: muted, fontSize: sizes.caption, fontWeight: "600" as const },
    pill: { fontSize: sizes.caption, fontWeight: "600" as const },
    pillActive: { fontSize: sizes.small, fontWeight: "700" as const },
    mono: { color: foreground, fontFamily: "monospace", fontSize: sizes.caption },
    accent: { color: theme.colors.accent, fontSize: sizes.caption },
    danger: { color: theme.colors.statusDanger, fontSize: sizes.caption },
    success: { color: theme.colors.statusSuccess, fontSize: sizes.caption },
    warning: { color: theme.colors.statusWarning, fontSize: sizes.caption },
  };
}

export type TextStyles = ReturnType<typeof textStyles>;
