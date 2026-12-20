import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useAgent, useComposers, usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import { Icon, Modal, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import { agentReplyRpc } from "../shared/contracts";
import {
  followingTierFor,
  openAgentIdsFor,
  PICKER_SETTINGS_ID,
  pickerSettings,
  withFollowingTier,
  withPinnedIds,
  withLastSeenReply,
  withOpenAgentIds,
  withPinned,
} from "../shared/settings";
import {
  closeExpandedCard,
  filterFollowedByTier,
  longPressChip,
  pressChip,
  resolveFollowedAgents,
} from "./footer-model";
import { footerMaxHeight } from "./card-layout";
import { FollowedAgentCard, type PlayAudio } from "./followed-agent-card";
import { FollowedAgentChip } from "./followed-agent-chip";
import {
  agentStatusLabel,
  broadcastResults,
  flattenSections,
  multiPickerSections,
  pickerButtonLabel,
  quickSelection,
  toggleSelection,
  type BroadcastResultRow,
  type QuickSelect,
} from "./multi-picker-model";
import { StatusAvatar } from "./status-avatar";
import { setFollowingChipCount } from "./following-presence";
import { subscribeMultiPickerRequest, takeMultiPickerRequest } from "./multi-picker-request";
import { setSelectedTarget } from "./target-selection";
import { prefillDecision } from "./to-pill-model";
import { textStyles } from "./text-styles";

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
  const includeBackground =
    settings.status === "ready" ? settings.values.includeBackgroundAgents : true;
  const includeClosed =
    settings.status === "ready" ? settings.values.includeClosedInPickers : false;
  const [agents, setAgents] = useState<AliasAgent[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [pickerMessage, setPickerMessage] = useState("");
  const [broadcastRows, setBroadcastRows] = useState<BroadcastResultRow[]>([]);
  const sendToAgent = useRpc(agentReplyRpc);
  const [expandedAgentIds, setExpandedAgentIds] = useState<string[]>([]);

  useEffect(() => {
    void Promise.all([
      paseo.agents.list({
        filter: { includeArchived: false, includeBackground },
      }),
      paseo.workspaces.list(),
    ])
      .then(([agentList, workspaceList]) => {
        const names = new Map(workspaceList.entries.map((entry) => [entry.id, entry.name]));
        setAgents(toAliasAgents(agentList.entries, names));
      })
      .catch(() => setAgents([]));
  }, [paseo, includeBackground]);

  const workspaceKey = currentAgent?.workspaceId ?? agentId;
  const tier = settings.status === "ready" ? followingTierFor(settings.values, workspaceKey) : "here";
  const pinnedAgentIds = settings.status === "ready" ? settings.values.pinnedAgentIds : [];
  const lastSeenByAgent =
    settings.status === "ready" ? settings.values.lastSeenReplyByAgent : {};
  const quickReplies =
    settings.status === "ready" ? settings.values.quickReplyPresets : ["Continue", "Status?"];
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
  const pickerSections = useMemo(
    () => multiPickerSections(agents, workspaceKey, agentId, includeClosed),
    [agents, workspaceKey, agentId, includeClosed],
  );
  const pickerAgents = useMemo(() => flattenSections(pickerSections), [pickerSections]);
  const expandedAgents = expandedAgentIds
    .map((id) => tierAgents.find((agent) => agent.id === id))
    .filter((agent): agent is AliasAgent => Boolean(agent));

  const composers = useComposers({ agentId });
  const composer = composers[0] ?? null;
  const prefillOnCardOpen =
    settings.status === "ready" ? settings.values.prefillOnCardOpen : false;
  const previousOpenIds = useRef<string[]>([]);

  useEffect(() => {
    setFollowingChipCount(agentId, tierAgents.length);
    return () => setFollowingChipCount(agentId, 0);
  }, [agentId, tierAgents.length]);

  useEffect(
    () =>
      subscribeMultiPickerRequest(() => {
        if (takeMultiPickerRequest() === agentId) setPickerOpen(true);
      }),
    [agentId],
  );

  useEffect(() => {
    const previous = previousOpenIds.current;
    previousOpenIds.current = expandedAgentIds;
    const newlyOpened = expandedAgentIds.filter((id) => !previous.includes(id));
    const openedId = newlyOpened[newlyOpened.length - 1];
    if (!openedId) return;
    const opened = resolution.followed.find((agent) => agent.id === openedId);
    if (!opened) return;
    setSelectedTarget(agentId, {
      id: opened.id,
      name: opened.title?.trim() || opened.id,
      status: opened.status,
      workspaceId: opened.workspaceId ?? null,
      workspaceName: opened.workspaceName ?? null,
    });
    if (composer && prefillDecision(prefillOnCardOpen, composer.prompt)) {
      composer.setPrompt("/to ");
    }
  }, [expandedAgentIds, resolution.followed, agentId, composer, prefillOnCardOpen]);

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
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.caption, fontWeight: "600", flex: 1 }}>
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
                    fontSize: textStyles(theme).sizes.small,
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
              onPress={() => setPickerOpen((current) => !current)}
              style={{ width: 68, alignItems: "center", gap: 2 }}
            >
              <StatusAvatar
                tone="muted"
                theme={theme}
                label="+"
                size={44}
                filled={pickerOpen}
              />
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.small }}>Add</Text>
            </Pressable>
          </ScrollView>
          {expandedAgents.map((expandedAgent) => (
            <FollowedAgentCard
              key={expandedAgent.id}
              agent={expandedAgent}
              fromAgentId={agentId}
              hostId={host.id}
              footerBudget={footerMaxHeight()}
              openCardCount={expandedAgents.length}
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
              quickReplies={quickReplies}
            />
          ))}

      <Modal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title="Add agents"
      >
        <Modal.Content>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {(
                [
                  ["idle-here", "All idle here"],
                  ["idle", "All idle"],
                  ["clear", "Clear"],
                ] as Array<[QuickSelect, string]>
              ).map(([mode, label]) => (
                <Pressable
                  key={mode}
                  onPress={() => setSelectedAgentIds(quickSelection(pickerSections, mode))}
                  style={{
                    paddingVertical: 4,
                    paddingHorizontal: 9,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.surface2,
                  }}
                >
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.caption }}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView style={{ maxHeight: 320 }}>
              {pickerSections.map((section) => (
                <View key={section.workspaceId ?? "unknown"} style={{ gap: 3, marginBottom: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <Icon name="Folder" size={12} color={theme.colors.foregroundMuted} />
                    <Text style={{ color: theme.colors.foreground, fontWeight: "600", fontSize: textStyles(theme).sizes.body }}>
                      {section.workspaceName}
                    </Text>
                    {section.isCurrent ? (
                      <View
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                          borderRadius: 999,
                          backgroundColor: theme.colors.surface2,
                        }}
                      >
                        <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.tiny }}>
                          Here
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {section.agents.map((entry) => {
                    const selected = selectedAgentIds.includes(entry.id);
                    const status = agentStatusLabel(entry);
                    return (
                      <Pressable
                        key={entry.id}
                        disabled={entry.unreachable}
                        onPress={() =>
                          setSelectedAgentIds((current) => toggleSelection(current, entry.id))
                        }
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                          paddingVertical: 5,
                          opacity: entry.unreachable ? 0.55 : 1,
                        }}
                      >
                        <View
                          style={{
                            width: 16,
                            height: 16,
                            borderRadius: 4,
                            borderWidth: 1,
                            borderColor: selected ? theme.colors.accent : theme.colors.border,
                            backgroundColor: selected ? theme.colors.accent : "transparent",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {selected ? (
                            <Icon name="Check" size={10} color={theme.colors.accentForeground} />
                          ) : null}
                        </View>
                        <Text style={{ color: theme.colors.foreground, fontSize: textStyles(theme).sizes.body, flex: 1 }} numberOfLines={1}>
                          {entry.name}
                        </Text>
                        <Text
                          style={{
                            color:
                              status.tone === "danger"
                                ? theme.colors.statusDanger
                                : status.tone === "active"
                                  ? theme.colors.accent
                                  : theme.colors.foregroundMuted,
                            fontSize: textStyles(theme).sizes.caption,
                          }}
                        >
                          {status.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </ScrollView>

            <TextInput
              value={pickerMessage}
              onChangeText={setPickerMessage}
              placeholder="Message to send"
              placeholderTextColor={theme.colors.foregroundMuted}
              multiline
              style={{
                color: theme.colors.foreground,
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                paddingHorizontal: 8,
                paddingVertical: 6,
                maxHeight: 80,
              }}
            />

            <Pressable
              disabled={selectedAgentIds.length === 0}
              onPress={() => {
                void (async () => {
                  const ids = selectedAgentIds;
                  if (ids.length === 0) return;
                  if (settings.status === "ready") {
                    await writeSettings({
                      revision: settings.revision,
                      values: withPinnedIds(settings.values, ids),
                    }).catch(() => {});
                  }
                  if (!pickerMessage.trim()) {
                    setPickerOpen(false);
                    return;
                  }
                  const results: Record<string, { ok: boolean; error: string | null }> = {};
                  for (const id of ids) {
                    try {
                      results[id] = await sendToAgent({
                        fromAgentId: agentId,
                        recipientId: id,
                        message: pickerMessage.trim(),
                      });
                    } catch (sendError) {
                      results[id] = {
                        ok: false,
                        error:
                          sendError instanceof Error ? sendError.message : "Send failed.",
                      };
                    }
                  }
                  setBroadcastRows(broadcastResults(ids, results));
                })();
              }}
              style={{
                alignItems: "center",
                paddingVertical: 9,
                borderRadius: 8,
                backgroundColor:
                  selectedAgentIds.length === 0
                    ? theme.colors.surface2
                    : theme.colors.accent,
              }}
            >
              <Text
                style={{
                  color:
                    selectedAgentIds.length === 0
                      ? theme.colors.foregroundMuted
                      : theme.colors.accentForeground,
                  fontWeight: "600",
                  fontSize: textStyles(theme).sizes.body,
                }}
              >
                {pickerButtonLabel(selectedAgentIds.length, pickerMessage.trim().length > 0)}
              </Text>
            </Pressable>

            {broadcastRows.length > 0 ? (
              <View style={{ gap: 2 }}>
                {broadcastRows.map((row) => (
                  <Text
                    key={row.agentId}
                    style={{
                      color:
                        row.label === "Failed"
                          ? theme.colors.statusDanger
                          : theme.colors.foregroundMuted,
                      fontSize: textStyles(theme).sizes.caption,
                    }}
                  >
                    {pickerAgents.find((entry) => entry.id === row.agentId)?.name ?? row.agentId}:{" "}
                    {row.label}
                    {row.error ? ` · ${row.error}` : ""}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        </Modal.Content>
      </Modal>
    </View>
  );
}
