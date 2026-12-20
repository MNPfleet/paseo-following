import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useAgent, usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import { ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import {
  followingTierFor,
  footerCompactFor,
  openAgentIdsFor,
  PICKER_SETTINGS_ID,
  pickerSettings,
  withFollowingTier,
  withFooterCompact,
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
  pressFooterToggle,
  resolveFollowedAgents,
} from "./footer-model";
import { cardMaxHeight, footerMaxHeight } from "./card-layout";
import { FollowedAgentCard, type PlayAudio } from "./followed-agent-card";
import { FollowedAgentChip } from "./followed-agent-chip";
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
  const [adding, setAdding] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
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
  const compact = settings.status === "ready" ? footerCompactFor(settings.values, workspaceKey) : true;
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
    () => footerPickerOptions(agents, pickerQuery, followedIds),
    [agents, pickerQuery, followedIds],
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

  const setCompact = useCallback(
    (next: boolean) => {
      if (settings.status !== "ready") return;
      void writeSettings({
        revision: settings.revision,
        values: withFooterCompact(settings.values, workspaceKey, next),
      }).catch(() => {});
    },
    [settings, writeSettings, workspaceKey],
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
        maxHeight: compact ? footerMaxHeight(true) : undefined,
        overflow: compact ? "hidden" : "visible",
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
        <Pressable
          accessibilityLabel={compact ? "Expand followed agents" : "Collapse followed agents"}
          onPress={() => {
            const next = pressFooterToggle({
              mode: compact ? "compact" : "full",
              expandedAgentIds,
            });
            updateExpanded(next.expandedAgentIds);
            setCompact(next.mode === "compact");
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
            {compact ? "▸" : "▾"}
          </Text>
        </Pressable>
      </View>

      {compact ? (
        <>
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
                    { mode: compact ? "compact" : "full", expandedAgentIds },
                    agent.id,
                  );
                  updateExpanded(next.expandedAgentIds);
                }}
                onLongPress={() => {
                  const next = longPressChip(
                    { mode: compact ? "compact" : "full", expandedAgentIds },
                    agent.id,
                  );
                  updateExpanded(next.expandedAgentIds);
                }}
                onSeen={(timestamp) => markSeen(agent.id, timestamp)}
              />
            ))}
            {!adding ? (
              <Pressable onPress={() => setAdding(true)} style={{ width: 68, alignItems: "center", gap: 2 }}>
                <StatusAvatar tone="muted" theme={theme} label="+" size={44} />
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>Add</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          {expandedAgents.map((expandedAgent) => (
            <FollowedAgentCard
              key={expandedAgent.id}
              agent={expandedAgent}
              fromAgentId={agentId}
              hostId={host.id}
              maxHeight={cardMaxHeight(expandedAgents.length, true)}
              theme={theme}
              pinned={pinnedAgentIds.includes(expandedAgent.id)}
              onTogglePin={togglePin}
              onCollapse={() => {
                const next = closeExpandedCard(
                  { mode: compact ? "compact" : "full", expandedAgentIds },
                  expandedAgent.id,
                );
                updateExpanded(next.expandedAgentIds);
              }}
              onReplySeen={(timestamp) => markSeen(expandedAgent.id, timestamp)}
              playAudio={playAudio}
            />
          ))}
        </>
      ) : (
        resolution.followed.map((agent) => (
          <FollowedAgentCard
            key={agent.id}
            agent={agent}
            fromAgentId={agentId}
            hostId={host.id}
            maxHeight={cardMaxHeight(1, false)}
            theme={theme}
            pinned={pinnedAgentIds.includes(agent.id)}
            onTogglePin={togglePin}
            onReplySeen={(timestamp) => markSeen(agent.id, timestamp)}
            playAudio={playAudio}
          />
        ))
      )}

      {!compact && resolution.overflow > 0 ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
          +{resolution.overflow} more followed agent{resolution.overflow === 1 ? "" : "s"}
        </Text>
      ) : null}

      {adding ? (
        <View style={{ gap: 4 }}>
          <TextInput
            value={pickerQuery}
            onChangeText={setPickerQuery}
            placeholder="Search agents to pin"
            placeholderTextColor={theme.colors.foregroundMuted}
            autoFocus
            style={{
              color: theme.colors.foreground,
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
            }}
          />
          {pickerOptions.map((group) => (
            <Pressable
              key={group.key}
              onPress={() => {
                togglePin(group.primary.id, true);
                setPickerQuery("");
                setAdding(false);
              }}
              style={{ paddingVertical: 4 }}
            >
              <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>
                {group.name}
                {group.count > 1 ? ` ×${group.count}` : ""} · {group.primary.status} ·{" "}
                {group.primary.workspaceName ?? "unknown workspace"}
              </Text>
            </Pressable>
          ))}
          {pickerOptions.length === 0 ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
              No matching agents.
            </Text>
          ) : null}
        </View>
      ) : !compact ? (
        <Pressable onPress={() => setAdding(true)}>
          <Text style={{ color: theme.colors.accent, fontSize: 12 }}>Add agent</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
