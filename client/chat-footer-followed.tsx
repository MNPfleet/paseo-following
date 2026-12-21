import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useAgent, useComposers, usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import { Icon, Modal, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import { agentReplyRpc } from "../shared/contracts";
import {
  CARD_IDLE_TIMEOUT_MS,
  followingTierFor,
  type FollowingTier,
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
  compactChipWindow,
  filterFollowedByTier,
  mapAgentStatus,
  longPressChip,
  pressChip,
  resolveFollowedAgents,
  tierControlOptions,
  visibleFollowingAgents,
} from "./footer-model";
import { footerMaxHeight, quickPickListMaxHeight } from "./card-layout";
import { FollowedAgentCard, type PlayAudio } from "./followed-agent-card";
import { FollowedAgentChip } from "./followed-agent-chip";
import {
  agentStatusLabel,
  broadcastResults,
  dropEmptySections,
  flattenSections,
  multiPickerSections,
  pickerButtonLabel,
  quickSelection,
  toggleSelection,
  type BroadcastResultRow,
  type QuickSelect,
} from "./multi-picker-model";
import { StatusAvatar, StatusDot } from "./status-avatar";
import { setFollowingChipCount } from "./following-presence";
import { followingRowLayout, pressTierPill } from "./following-tier-control";
import { shouldMountSheet, sheetTitle, type SheetMode } from "./sheet-state";
import { subscribeMultiPickerRequest, takeMultiPickerRequest } from "./multi-picker-request";
import { setSelectedTarget } from "./target-selection";
import {
  prefillDecision,
  selectedAgentChips,
  suggestedSubtitle,
  toPopoverModel,
} from "./to-pill-model";
import { textStyles } from "./text-styles";

export function FollowedAgentsFooter({
  agentId,
  host,
  theme,
  playAudio,
}: PluginChatFooterItemProps & { playAudio: PlayAudio }) {
  const paseo = usePaseo();
  const { height: screenHeight } = useWindowDimensions();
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
  const [sheetMode, setSheetMode] = useState<SheetMode>(null);
  const [quickSelectedIds, setQuickSelectedIds] = useState<string[]>([]);
  const [quickMessage, setQuickMessage] = useState("");
  const [quickResults, setQuickResults] = useState<BroadcastResultRow[]>([]);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [pickerMessage, setPickerMessage] = useState("");
  const [broadcastRows, setBroadcastRows] = useState<BroadcastResultRow[]>([]);
  const sendToAgent = useRpc(agentReplyRpc);
  const [expandedAgentIds, setExpandedAgentIds] = useState<string[]>([]);
  const [compactExpanded, setCompactExpanded] = useState(false);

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
    () => filterFollowedByTier(resolution.followed, workspaceKey, tier, pinnedAgentIds),
    [resolution.followed, workspaceKey, tier, pinnedAgentIds],
  );
  const openAgentChipStyle =
    settings.status === "ready" ? settings.values.openAgentChipStyle : "hidden";
  const followingAgents = useMemo(
    () => visibleFollowingAgents(tierAgents, expandedAgentIds, openAgentChipStyle),
    [tierAgents, expandedAgentIds, openAgentChipStyle],
  );
  const compactWindow = useMemo(() => compactChipWindow(followingAgents, 6), [followingAgents]);
  const followingRowStyle =
    settings.status === "ready" ? settings.values.followingRowStyle : "compact";
  const pickerSections = useMemo(
    () => dropEmptySections(multiPickerSections(agents, workspaceKey, agentId, includeClosed)),
    [agents, workspaceKey, agentId, includeClosed],
  );
  const pickerAgents = useMemo(() => flattenSections(pickerSections), [pickerSections]);
  const suggestedCount =
    settings.status === "ready" ? settings.values.suggestedAgentCount : 3;
  const quickModel = useMemo(
    () =>
      toPopoverModel({
        agents,
        currentWorkspaceId: workspaceKey,
        currentAgentId: agentId,
        selectedIds: quickSelectedIds,
        cap: suggestedCount,
        includeClosed,
      }),
    [agents, workspaceKey, agentId, quickSelectedIds, suggestedCount, includeClosed],
  );
  const quickWorkspaceName =
    agents.find((agent) => agent.workspaceId === workspaceKey)?.workspaceName ??
    "Unnamed workspace";
  const quickListMax = quickPickListMaxHeight(
    screenHeight,
    quickModel.suggested.length + 2,
  );
  const quickStrip = selectedAgentChips(agents, quickSelectedIds);

  const composers = useComposers({ agentId });
  const composer = composers[0] ?? null;
  const prefillOnCardOpen =
    settings.status === "ready" ? settings.values.prefillOnCardOpen : false;
  const fullViewMode =
    settings.status === "ready" ? settings.values.fullViewMode : "reply-to-last";
  const idleTimeoutMs =
    settings.status === "ready"
      ? CARD_IDLE_TIMEOUT_MS[settings.values.cardIdleTimeout]
      : CARD_IDLE_TIMEOUT_MS["2m"];
  const previousOpenIds = useRef<string[]>([]);

  useEffect(() => {
    setFollowingChipCount(agentId, tierAgents.length);
    return () => setFollowingChipCount(agentId, 0);
  }, [agentId, tierAgents.length]);

  useEffect(
    () =>
      subscribeMultiPickerRequest(() => {
        if (takeMultiPickerRequest() === agentId) setSheetMode("full");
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

  const deliverToSelected = useCallback(
    async (ids: string[], message: string): Promise<BroadcastResultRow[]> => {
      if (ids.length === 0) return [];
      if (settings.status === "ready") {
        await writeSettings({
          revision: settings.revision,
          values: withPinnedIds(settings.values, ids),
        }).catch(() => {});
      }
      if (!message.trim()) return [];
      const outcomes: Record<string, { ok: boolean; error: string | null }> = {};
      for (const id of ids) {
        try {
          outcomes[id] = await sendToAgent({
            fromAgentId: agentId,
            recipientId: id,
            message: message.trim(),
          });
        } catch (sendError) {
          outcomes[id] = {
            ok: false,
            error: sendError instanceof Error ? sendError.message : "Send failed.",
          };
        }
      }
      return broadcastResults(ids, outcomes);
    },
    [settings, writeSettings, sendToAgent, agentId],
  );

  const applyQuick = useCallback(async () => {
    if (quickSelectedIds.length === 0) return;
    const rows = await deliverToSelected(quickSelectedIds, quickMessage);
    if (!quickMessage.trim()) {
      setSheetMode(null);
      return;
    }
    setQuickResults(rows);
  }, [quickSelectedIds, quickMessage, deliverToSelected]);

  const setTier = useCallback(
    (next: FollowingTier) => {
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

  const openChip = useCallback(
    (targetId: string) => {
      const next = pressChip({ expandedAgentIds }, targetId);
      updateExpanded(next.expandedAgentIds);
    },
    [expandedAgentIds, updateExpanded],
  );
  const addChip = useCallback(
    (targetId: string) => {
      const next = longPressChip({ expandedAgentIds }, targetId);
      updateExpanded(next.expandedAgentIds);
    },
    [expandedAgentIds, updateExpanded],
  );
  const closeCard = useCallback(
    (targetId: string) => {
      const next = closeExpandedCard({ expandedAgentIds }, targetId);
      updateExpanded(next.expandedAgentIds);
    },
    [expandedAgentIds, updateExpanded],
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
      {followingRowLayout(followingRowStyle, compactExpanded) === "compact" ? (
        <>
          <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: 6, alignItems: "center" }}
            >
              {compactWindow.visible.map((agent) => (
                <FollowedAgentChip
                  key={agent.id}
                  agent={agent}
                  currentWorkspaceId={workspaceKey}
                  tier={tier}
                  open={expandedAgentIds.includes(agent.id)}
                  lastSeen={lastSeenByAgent[agent.id] ?? null}
                  theme={theme}
                  onPress={openChip}
                  onLongPress={addChip}
                  onSeen={markSeen}
                  compact
                />
              ))}
              {compactWindow.overflow > 0 ? (
                <Pressable
                  onPress={() => setTier("everywhere")}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.small }}>
                    +{compactWindow.overflow}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setSheetMode((current) => (current === "quick" ? null : "quick"))}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  borderWidth: 1,
                  borderStyle: "dashed",
                  borderColor: theme.colors.border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: theme.colors.foregroundMuted }}>+</Text>
              </Pressable>
            </ScrollView>
            <Pressable
              onPress={() =>
                setCompactExpanded((current) => pressTierPill(current))
              }
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 3,
                paddingVertical: 5,
                paddingHorizontal: 8,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface2,
              }}
            >
              <Icon name="Eye" size={11} color={theme.colors.foregroundMuted} />
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.small }}>
                {tierControlOptions(tier).find((item) => item.selected)?.label ?? "Here"}
              </Text>
              <Icon name="ChevronDown" size={11} color={theme.colors.foregroundMuted} />
            </Pressable>
          </View>
        </>
      ) : (
        <>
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
          {tierControlOptions(tier).map((item) => {
            const active = item.selected;
            const option = item.tier;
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
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {compactExpanded ? (
          <Pressable
            accessibilityLabel="Collapse to compact Following row"
            onPress={() => setCompactExpanded(false)}
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: theme.colors.border,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="ChevronUp" size={12} color={theme.colors.foregroundMuted} />
          </Pressable>
        ) : null}
      </View>


          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8, alignItems: "center" }}
          >
            {followingAgents.map((agent) => (
              <FollowedAgentChip
                key={agent.id}
                agent={agent}
                currentWorkspaceId={workspaceKey}
                tier={tier}
                open={expandedAgentIds.includes(agent.id)}
                lastSeen={lastSeenByAgent[agent.id] ?? null}
                theme={theme}
                onPress={openChip}
                onLongPress={addChip}
                onSeen={markSeen}
              />
            ))}
            <Pressable
              onPress={() => setSheetMode((current) => (current === "quick" ? null : "quick"))}
              style={{ width: 68, alignItems: "center", gap: 2 }}
            >
              <StatusAvatar
                tone="muted"
                theme={theme}
                label="+"
                size={44}
                filled={sheetMode === "quick"}
              />
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.small }}>Add</Text>
            </Pressable>
          </ScrollView>
        </>
      )}
          {expandedAgentIds.map((expandedAgentId) => (
            <FollowedAgentCard
              key={expandedAgentId}
              agentId={expandedAgentId}
              fromAgentId={agentId}
              hostId={host.id}
              footerBudget={footerMaxHeight()}
              openCardCount={expandedAgentIds.length}
              theme={theme}
              pinned={pinnedAgentIds.includes(expandedAgentId)}
              onTogglePin={togglePin}
              onCollapse={closeCard}
              onReplySeen={markSeen}
              playAudio={playAudio}
              quickReplies={quickReplies}
              fullViewMode={fullViewMode}
              idleTimeoutMs={idleTimeoutMs}
            />
          ))}

      {shouldMountSheet(sheetMode) ? (
      <Modal
        open
        onOpenChange={(open) => setSheetMode(open ? (sheetMode ?? "quick") : null)}
        title={sheetTitle(sheetMode)}
      >
        <Modal.Content scrollable={sheetMode === "full"}>
          {sheetMode === "quick" ? (
            <View style={{ gap: 8 }}>
              <Text style={textStyles(theme).sectionTitle}>SUGGESTED</Text>
              <ScrollView style={{ maxHeight: quickListMax }}>
              {quickModel.suggested.map((entry) => {
                const active = quickSelectedIds.includes(entry.id);
                const status = mapAgentStatus(entry);
                return (
                  <Pressable
                    key={entry.id}
                    onPress={() =>
                      setQuickSelectedIds((current) => toggleSelection(current, entry.id))
                    }
                    style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 5 }}
                  >
                    <StatusDot tone={status.tone} theme={theme} />
                    <View style={{ flex: 1 }}>
                      <Text style={textStyles(theme).body} numberOfLines={1}>
                        {entry.title?.trim() || entry.id}
                      </Text>
                      <Text style={textStyles(theme).mutedSmall} numberOfLines={1}>
                        {suggestedSubtitle(entry, new Date())}
                      </Text>
                    </View>
                    {active ? <Icon name="Check" size={12} color={theme.colors.accent} /> : null}
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => setQuickSelectedIds(quickModel.idleHere.map((entry) => entry.id))}
                style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 5 }}
              >
                <Icon name="Users" size={12} color={theme.colors.foregroundMuted} />
                <Text style={[textStyles(theme).body, { flex: 1 }]}>All idle here</Text>
                <Text style={textStyles(theme).mutedSmall}>
                  {quickModel.idleHere.length} agents in {quickWorkspaceName}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setSheetMode("full")}
                style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 5 }}
              >
                <Icon name="List" size={12} color={theme.colors.foregroundMuted} />
                <Text style={[textStyles(theme).body, { flex: 1 }]}>All agents</Text>
                <Text style={textStyles(theme).mutedSmall}>{quickModel.allAgentsCount} ›</Text>
              </Pressable>

              </ScrollView>

              {quickStrip.length > 0 ? (
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {quickStrip.map((chip) => (
                    <Pressable
                      key={chip.id}
                      onPress={() =>
                        setQuickSelectedIds((current) => toggleSelection(current, chip.id))
                      }
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 3,
                        paddingVertical: 3,
                        paddingHorizontal: 7,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: theme.colors.border,
                        backgroundColor: theme.colors.surface2,
                      }}
                    >
                      <Text style={{ color: theme.colors.foreground, fontSize: textStyles(theme).sizes.small }}>
                        {chip.initial} {chip.name} ×
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <TextInput
                value={quickMessage}
                onChangeText={setQuickMessage}
                onKeyPress={(event) => {
                  if (event.nativeEvent.key === "Escape") setSheetMode(null);
                }}
                placeholder="Message"
                placeholderTextColor={theme.colors.foregroundMuted}
                multiline
                style={{
                  color: theme.colors.foreground,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  maxHeight: 72,
                }}
              />
              <Pressable
                disabled={quickSelectedIds.length === 0}
                onPress={() => void applyQuick()}
                style={{
                  alignItems: "center",
                  paddingVertical: 8,
                  borderRadius: 8,
                  backgroundColor:
                    quickSelectedIds.length === 0
                      ? theme.colors.surface2
                      : theme.colors.accent,
                }}
              >
                <Text
                  style={{
                    color:
                      quickSelectedIds.length === 0
                        ? theme.colors.foregroundMuted
                        : theme.colors.accentForeground,
                    fontWeight: "600",
                  }}
                >
                  {pickerButtonLabel(quickSelectedIds.length, quickMessage.trim().length > 0)}
                </Text>
              </Pressable>
              {quickResults.length > 0 ? (
                <View style={{ gap: 2 }}>
                  {quickResults.map((row) => (
                    <Text
                      key={row.agentId}
                      style={[
                        textStyles(theme).mutedSmall,
                        row.label === "Failed" ? { color: theme.colors.statusDanger } : null,
                      ]}
                    >
                      {agents.find((entry) => entry.id === row.agentId)?.title?.trim() ?? row.agentId}:{" "}
                      {row.label}
                      {row.error ? ` · ${row.error}` : ""}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          ) : (
          <>
          <View style={{ flex: 1, minHeight: 0, gap: 8 }}>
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

            <ScrollView style={{ flex: 1, minHeight: 0 }}>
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
                  if (selectedAgentIds.length === 0) return;
                  const rows = await deliverToSelected(selectedAgentIds, pickerMessage);
                  if (!pickerMessage.trim()) {
                    setSheetMode(null);
                    return;
                  }
                  setBroadcastRows(rows);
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
          </>
          )}
        </Modal.Content>
      </Modal>
      ) : null}
    </View>
  );
}
