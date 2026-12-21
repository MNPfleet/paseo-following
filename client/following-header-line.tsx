import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useCallback, useSyncExternalStore } from "react";
import { Pressable, Text } from "react-native";
import type { AliasAgent } from "../shared/resolve";
import { followingHeaderView } from "./following-row-model";
import { getSelectedTargets, subscribeSelectedTarget } from "./target-selection";
import { textStyles } from "./text-styles";

function useSelectedTargets(agentId: string) {
  return useSyncExternalStore(
    useCallback((listener: () => void) => subscribeSelectedTarget(agentId, listener), [agentId]),
    useCallback(() => getSelectedTargets(agentId), [agentId]),
    useCallback(() => getSelectedTargets(agentId), [agentId]),
  );
}

export function FollowingHeaderLine({
  agentId,
  agents,
  activityAgentId,
  onReset,
  theme,
}: {
  agentId: string;
  agents: readonly AliasAgent[];
  activityAgentId: string | null;
  onReset(): void;
  theme: PluginChatFooterItemProps["theme"];
}) {
  const targets = useSelectedTargets(agentId);
  const view = followingHeaderView({
    state: { activityAgentId },
    targets,
    agents,
    now: new Date(),
  });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Reset Following header to current target"
      onPress={onReset}
      style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 18 }}
    >
      <Icon
        name={view.icon}
        size={11}
        color={view.muted ? theme.colors.foregroundMuted : theme.colors.foreground}
      />
      <Text
        numberOfLines={1}
        style={{
          color: view.muted ? theme.colors.foregroundMuted : theme.colors.foreground,
          fontSize: textStyles(theme).sizes.caption,
        }}
      >
        {view.text}
      </Text>
    </Pressable>
  );
}
