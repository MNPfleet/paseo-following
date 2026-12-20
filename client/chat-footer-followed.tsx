import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useAgent, usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import { ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import {
  followingTierFor,
  openAgentIdsFor,
  PICKER_SETTINGS_ID,
  pickerSettings,
  withFollowingTier,
  withLastSeenReply,
  withOpenAgentIds,
  withPinned,
} from "../shared/settings";
import {
  closeExpandedCard,
  filterFollowedByTier,
  footerPickerOptions,
  longPressChip,
  pressChip,
  resolveFollowedAgents,
} from "./footer-model";
import { cardMaxHeight, footerMaxHeight } from "./card-layout";
import { FollowedAgentCard, type PlayAudio } from "./followed-agent-card";
import { FollowedAgentChip } from "./followed-agent-chip";
import {
  INITIAL_PARTICIPANT_PICKER,
  participantPickerReducer,
} from "./participant-picker";
import { StatusAvatar } from "./status-avatar";

export function FollowedAgentsFooter({
  agentId,
  host,
  theme,
  playAudio,
}: PluginChatFooterItemProps & { playAudio: PlayAudio }) {
  const paseo = usePaseo();
  const currentAgent = useAgent(agentId, (snapshot) => ({
    background: snapshot.background,
    workspaceId: snapshot.workspaceId,
  }));
  const settings = useSettings(pickerSettings);
  const writeSettings = useRpc(settingsRpc(PICKER_SETTINGS_ID).write);
  const [agents, setAgents] = useState<AliasAgent[]>([]);
  const [picker, dispatchPicker] = useReducer(
    participantPickerReducer,
    INITIAL_PARTICIPANT_PICKER,
  );
  const [expandedAgentIds, setExpandedAgentIds] = useState<string[]>([]);

  useEffect(() => {
    void Promise.all([
      paseo.agents.list({ filter: { includeArchived: false, includeBackground: true } }),
      paseo.workspaces.list(),
    ])
      .then(([agentList, workspaceList]) => {
        const names = new Map(workspaceList.entries.map((entry) => [entry.id, entry.name]));
        setAgents(toAliasAgents(agentList.entries, names));
      })
      .catch(() => setAgents([]));
  }, [paseo]);

  const workspaceKey = currentAgent?.workspaceId ?? agentId;
  const tier = settings.status === "ready" ? followingTierFor(settings.values, workspaceKey) : "here";
  const pinnedAgentIds = settings.status === "ready" ? settings.values.pinnedAgentIds : [];
  const lastSeenByAgent =
    settings.status === "ready" ? settings.values.lastSeenReplyByAgent : {};
  const resolution = useMemo(
    () =>
      resolveFollowedAgents({
        currentAgentId: agentId,
        pinnedAgentIds,
        agents,
      }),
    [agentId, pinnedAgentIds, agents],
  );
  const tierAgents = useMemo(
    () => filterFollowedByTier(resolution.followed, workspaceKey, tier),
    [resolution.followed, workspaceKey, tier],
  );
  const followedIds = useMemo(
    () => resolution.followed.map((agent) => agent.id),
    [resolution.followed],
  );
  const pickerOptions = useMemo(
    () => footerPickerOptions(agents, picker.query, followedIds, workspaceKey),
    [agents, picker.query, followedIds, workspaceKey],
  );
  const expandedAgents = expandedAgentIds
    .map((id) => tierAgents.find((agent) => agent.id === id))
    .filter((agent): agent is AliasAgent => Boolean(agent));

  const togglePin = useCallback(
    (targetId: string, pinned: boolean) => {
      if (settings.status !== "ready") return;
      void writeSettings({
        revision: settings.revision,
        values: withPinned(settings.values, targetId, pinned),
      }).catch(() => {});
    },
    [settings, writeSettings],
  );

  const markSeen = useCallback(
    (targetId: string, timestamp: string) => {
      if (settings.status !== "ready") return;
      if (settings.values.lastSeenReplyByAgent[targetId] === timestamp) return;
      void writeSettings({
        revision: settings.revision,
        values: withLastSeenReply(settings.values, targetId, timestamp),
      }).catch(() => {});
    },
    [settings, writeSettings],
  );

  const setTier = useCallback(
    (next: "here" | "everywhere") => {
      if (settings.status !== "ready") return;
      void writeSettings({
        revision: settings.revision,
        values: withFollowingTier(settings.values, workspaceKey, next),
      }).catch(() => {});
    },
    [settings, writeSettings, workspaceKey],
  );

  useEffect(() => {
    if (settings.status !== "ready") return;
    const next = openAgentIdsFor(settings.values, workspaceKey);
    setExpandedAgentIds((current) =>
      current.length === next.length && current.every((id, index) => id === next[index])
        ? current
        : next,
    );
  }, [settings, workspaceKey]);

  const updateExpanded = useCallback(
    (next: string[]) => {
      setExpandedAgentIds(next);
      if (settings.status !== "ready") return;
      void writeSettings({
        revision: settings.revision,
        values: withOpenAgentIds(settings.values, workspaceKey, next),
      }).catch(() => {});
    },
    [settings, writeSettings, workspaceKey],
  );

  if (currentAgent?.background) return null;

  return (
    <View
      style={{
        gap: 6,
        paddingVertical: 6,
        maxHeight: footerMaxHeight(),
        overflow: "hidden",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600", flex: 1 }}>
          Following
        </Text>
        <View
          style={{
            flexDirection: "row",
            padding: 2,
            borderRadius: 999,
            backgroundColor: theme.colors.surface2,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          {(["here", "everywhere"] as const).map((option) => {
            const active = tier === option;
            return (
              <Pressable
                key={option}
                onPress={() => setTier(option)}
                style={{
                  paddingVertical: 3,
                  paddingHorizontal: 8,
                  borderRadius: 999,
                  backgroundColor: active ? theme.colors.foreground : "transparent",
                }}
              >
                <Text
                  style={{
                    color: active ? theme.colors.surface0 : theme.colors.foregroundMuted,
                    fontSize: 10,
                    fontWeight: active ? "700" : "500",
                  }}
                >
                  {option === "here" ? "Here" : "Everywhere"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>


          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8, alignItems: "center" }}
          >
            {tierAgents.map((agent) => (
              <FollowedAgentChip
                key={agent.id}
                agent={agent}
                currentWorkspaceId={workspaceKey}
                tier={tier}
                open={expandedAgentIds.includes(agent.id)}
                lastSeen={lastSeenByAgent[agent.id] ?? null}
                theme={theme}
                onPress={() => {
                  const next = pressChip(
                    { expandedAgentIds },
                    agent.id,
                  );
                  updateExpanded(next.expandedAgentIds);
                }}
                onLongPress={() => {
                  const next = longPressChip(
                    { expandedAgentIds },
                    agent.id,
                  );
                  updateExpanded(next.expandedAgentIds);
                }}
                onSeen={(timestamp) => markSeen(agent.id, timestamp)}
              />
            ))}
            <Pressable
              onPress={() => dispatchPicker({ type: "toggle" })}
              style={{ width: 68, alignItems: "center", gap: 2 }}
            >
              <StatusAvatar
                tone="muted"
                theme={theme}
                label="+"
                size={44}
                filled={picker.open}
              />
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>Add</Text>
            </Pressable>
          </ScrollView>
          {expandedAgents.map((expandedAgent) => (
            <FollowedAgentCard
              key={expandedAgent.id}
              agent={expandedAgent}
              fromAgentId={agentId}
              hostId={host.id}
              maxHeight={cardMaxHeight(expandedAgents.length)}
              theme={theme}
              pinned={pinnedAgentIds.includes(expandedAgent.id)}
              onTogglePin={togglePin}
              onCollapse={() => {
                const next = closeExpandedCard(
                  { expandedAgentIds },
                  expandedAgent.id,
                );
                updateExpanded(next.expandedAgentIds);
              }}
              onReplySeen={(timestamp) => markSeen(expandedAgent.id, timestamp)}
              playAudio={playAudio}
            />
          ))}

      {picker.open ? (
        <>
          <Pressable
            onPress={() => dispatchPicker({ type: "close" })}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 1 }}
          />
          <View style={{ gap: 4, zIndex: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <TextInput
                value={picker.query}
                onChangeText={(value) => dispatchPicker({ type: "query", value })}
                onKeyPress={(event) =>
                  dispatchPicker({ type: "key", key: event.nativeEvent.key })
                }
                placeholder="Search agents to pin"
                placeholderTextColor={theme.colors.foregroundMuted}
                autoFocus
                style={{
                  flex: 1,
                  color: theme.colors.foreground,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                }}
              />
              <Pressable
                accessibilityLabel="Close agent search"
                hitSlop={8}
                onPress={() => dispatchPicker({ type: "close" })}
              >
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 16 }}>×</Text>
              </Pressable>
            </View>
            {pickerOptions.map((group) => (
              <Pressable
                key={group.key}
                onPress={() => {
                  togglePin(group.primary.id, true);
                  dispatchPicker({ type: "close" });
                }}
                style={{ paddingVertical: 4 }}
              >
                <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>
                  {group.name}
                  {group.count > 1 ? ` ×${group.count}` : ""} · {group.primary.status} ·{" "}
                  {group.primary.workspaceName ?? "Unnamed workspace"}
                </Text>
              </Pressable>
            ))}
            {pickerOptions.length === 0 ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                No matching agents.
              </Text>
            ) : pickerOptions.length >= 20 ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                Showing 20 agents. Refine your search for more.
              </Text>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}
