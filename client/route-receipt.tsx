import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useAgent } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import {
  formatReceipt,
  receiptDeepLink,
  type ReceiptData,
} from "../shared/receipt";
import { openExternal } from "./web";

export function RouteReceipt({ item, theme, host }: PluginTimelineItemProps<ReceiptData>) {
  const data = item.data;
  const liveTarget = useAgent(data.targetAgentId ?? "");
  const view = formatReceipt(
    data,
    liveTarget ? { status: liveTarget.status, lastActivityAt: liveTarget.lastActivityAt } : null,
  );
  const styles = useMemo(
    () => ({
      card: {
        gap: 6,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 10,
        padding: 12,
        backgroundColor: theme.colors.surface1,
      },
      header: {
        flexDirection: "row" as const,
        justifyContent: "space-between" as const,
        alignItems: "center" as const,
        gap: 8,
      },
      title: { color: theme.colors.foreground, fontWeight: "600" as const, flexShrink: 1 },
      state: {
        color:
          view.stateCode === "failed" ||
          view.stateCode === "error" ||
          view.stateCode === "unreachable"
            ? theme.colors.statusDanger
            : view.stateCode === "working" || view.stateCode === "starting"
              ? theme.colors.statusWarning
              : view.stateCode === "idle"
                ? theme.colors.statusSuccess
                : theme.colors.foregroundMuted,
        fontWeight: "600" as const,
      },
      detail: { color: theme.colors.foregroundMuted },
      preview: { color: theme.colors.foreground },
      footer: { color: theme.colors.foregroundMuted },
      actions: { flexDirection: "row" as const, gap: 8, marginTop: 4 },
      button: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: theme.colors.accent,
        alignSelf: "flex-start" as const,
      },
      buttonText: { color: theme.colors.accentForeground, fontWeight: "600" as const },
    }),
    [theme, view.stateCode],
  );

  const targetAgentId = data.targetAgentId;
  const serverId = data.hostId ?? host.id;
  const openTarget = targetAgentId
    ? () => {
        void openExternal(receiptDeepLink(serverId, targetAgentId));
      }
    : null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{view.title}</Text>
        <Text style={styles.state}>{view.stateLabel}</Text>
      </View>
      <Text style={styles.detail}>{view.detail}</Text>
      {data.messagePreview.length > 0 ? (
        <Text style={styles.preview}>{data.messagePreview}</Text>
      ) : null}
      {view.footer ? <Text style={styles.footer}>{view.footer}</Text> : null}
      {openTarget && view.targetActionLabel ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={view.targetActionLabel}
            style={styles.button}
            onPress={openTarget}
          >
            <Text style={styles.buttonText}>{view.targetActionLabel}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
