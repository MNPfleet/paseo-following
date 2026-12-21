import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { openExternalUrl, useAgent, useComposers, usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import { Icon, Modal, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import { agentReplyRpc } from "../shared/contracts";
import { receiptDeepLink } from "../shared/receipt";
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
  agentInitials,
  cardToneForRing,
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
import { footerMaxHeight } from "./card-layout";
import { FollowedAgentCard, type PlayAudio } from "./followed-agent-card";
import { CardErrorBoundary } from "./card-error-boundary";
import { CardFallback } from "./card-fallback";
import { FollowedAgentChip } from "./followed-agent-chip";
import { FollowingHealthLine, FollowingTierControl } from "./following-header-line";
import {
  broadcastResults,
  toggleSelection,
  type BroadcastResultRow,
} from "./multi-picker-model";
import { StatusAvatar, StatusDot, toneColor } from "./status-avatar";
import { setFollowingChipCount } from "./following-presence";
import {
  buildSendSheetModel,
  toggleWorkspaceSelection,
} from "./send-sheet-model";
import { followingRowLayout } from "./following-tier-control";
import {
  agentTapReducer,
  INITIAL_AGENT_TAP,
  isTapSuppressed,
  suppressTarget,
  type AgentTapAction,
} from "./agent-tap";
import { SEND_SHEET_TITLE, shouldMountSheet } from "./sheet-state";
import { setSelectedTarget } from "./target-selection";
import {
  prefillDecision,
} from "./to-pill-model";
import { formatRelativeTime } from "./picker-model";
import {
  addTapReducer,
  DOUBLE_TAP_WINDOW_MS,
  INITIAL_ADD_TAP,
} from "./double-tap-add";
import { getTimelineStore, type PaseoTimelineApi } from "./timeline-store";
import {
  followingSegmentModel,
  shouldShowHealthLine,
  tierPressState,
  liveActivityLine,
  liveAvatarWindow,
} from "./following-row-model";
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
  const [agents, setAgents] = useState<AliasAgent[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetSelectedIds, setSheetSelectedIds] = useState<string[]>([]);
  const [sheetMessage, setSheetMessage] = useState("");
  const [sheetResults, setSheetResults] = useState<BroadcastResultRow[]>([]);
  const [sheetQuery, setSheetQuery] = useState("");
  const [idleOnly, setIdleOnly] = useState(false);
  const [unreachableOnly, setUnreachableOnly] = useState(false);
  const [collapsedWorkspaceIds, setCollapsedWorkspaceIds] = useState<string[]>([]);
  const [sheetPinNote, setSheetPinNote] = useState<string | null>(null);
  const sendToAgent = useRpc(agentReplyRpc);
  const [expandedAgentIds, setExpandedAgentIds] = useState<string[]>([]);
  const [compactExpanded, setCompactExpanded] = useState(false);
  const [liveExpanded, setLiveExpanded] = useState(false);
  const [addTap, setAddTap] = useState(INITIAL_ADD_TAP);
  const addTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const fullViewMode =
    settings.status === "ready" ? settings.values.fullViewMode : "reply-to-last";
  const idleTimeoutMs =
    settings.status === "ready"
      ? CARD_IDLE_TIMEOUT_MS[settings.values.cardIdleTimeout]
      : CARD_IDLE_TIMEOUT_MS["2m"];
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
  const followingAgentsKey = followingAgents.map((agent) => agent.id).join(",");
  const ultraSegments = useMemo(
    () => followingSegmentModel(followingAgents).segments,
    [followingAgents],
  );
  const liveWindow = useMemo(() => liveAvatarWindow(followingAgents), [followingAgents]);
  const liveLine = useMemo(
    () => liveActivityLine(followingAgents, new Date()),
    [followingAgents],
  );
  const liveLineTone = useMemo(() => {
    const latest =
      followingAgents.find((agent) => agent.id === liveLine.agentId) ?? followingAgents[0];
    return latest ? mapAgentStatus(latest).tone : "muted";
  }, [followingAgents, liveLine.agentId]);
  const debugMetrics =
    settings.status === "ready" ? settings.values.timelineDebugMetrics : false;

  const composers = useComposers({ agentId });
  const composer = composers[0] ?? null;
  const prefillOnCardOpen =
    settings.status === "ready" ? settings.values.prefillOnCardOpen : false;
  const previousOpenIds = useRef<string[]>([]);

  useEffect(() => {
    setFollowingChipCount(agentId, tierAgents.length);
    return () => setFollowingChipCount(agentId, 0);
  }, [agentId, tierAgents.length]);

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

  useEffect(() => {
    const store = getTimelineStore(paseo as unknown as PaseoTimelineApi);
    store.setDebug(debugMetrics);
  }, [paseo, debugMetrics]);

  useEffect(() => {
    const store = getTimelineStore(paseo as unknown as PaseoTimelineApi);
    const ids = followingAgentsKey ? followingAgentsKey.split(",") : [];
    const releases = ids.map((id) => store.prefetch(id));
    return () => {
      for (const release of releases) release();
    };
  }, [paseo, followingAgentsKey]);

  const compactWindow = useMemo(() => compactChipWindow(followingAgents, 6), [followingAgents]);
  const followingRowStyle =
    settings.status === "ready" ? settings.values.followingRowStyle : "compact";
  const followingLayout = followingRowLayout(followingRowStyle, compactExpanded);
  const suggestedCount =
    settings.status === "ready" ? settings.values.suggestedAgentCount : 3;
  const sendModel = useMemo(
    () =>
      buildSendSheetModel({
        agents,
        currentWorkspaceId: workspaceKey,
        currentAgentId: agentId,
        selectedIds: sheetSelectedIds,
        filters: {
          query: sheetQuery,
          idleOnly,
          unreachableOnly,
          collapsedWorkspaceIds,
        },
        suggestedCount,
        hasMessage: sheetMessage.trim().length > 0,
      }),
    [
      agents,
      workspaceKey,
      agentId,
      sheetSelectedIds,
      sheetQuery,
      idleOnly,
      unreachableOnly,
      collapsedWorkspaceIds,
      suggestedCount,
      sheetMessage,
    ],
  );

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

  const pinAndDeliverToSelected = useCallback(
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

  const applySheet = useCallback(async () => {
    if (sheetSelectedIds.length === 0) return;
    const ids = sheetSelectedIds;
    const rows = await pinAndDeliverToSelected(ids, sheetMessage);
    setSheetPinNote(`${ids.length} agent${ids.length === 1 ? "" : "s"} added to Main.`);
    if (!sheetMessage.trim()) {
      setSheetOpen(false);
      return;
    }
    setSheetResults(rows);
  }, [sheetSelectedIds, sheetMessage, pinAndDeliverToSelected]);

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

  const handleTierPress = useCallback(
    (option: FollowingTier) => {
      const next = tierPressState({
        setting: followingRowStyle,
        currentTier: tier,
        pressedTier: option,
        expanded: compactExpanded,
      });
      if (next.tier !== tier) setTier(next.tier);
      setCompactExpanded(next.expanded);
    },
    [followingRowStyle, tier, compactExpanded, setTier],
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

  const agentTapState = useRef(INITIAL_AGENT_TAP);
  const agentTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressTapUntil = useRef<Record<string, number>>({});

  const runAgentTapActions = useCallback(
    (actions: readonly AgentTapAction[]) => {
      for (const action of actions) {
        if (action.kind === "open-card") openChip(action.agentId);
        else if (action.kind === "open-session") {
          void openExternalUrl(receiptDeepLink(host.id, action.agentId));
        } else addChip(action.agentId);
      }
    },
    [openChip, addChip, host.id],
  );

  const handleAgentTap = useCallback(
    (targetId: string) => {
      if (isTapSuppressed(suppressTapUntil.current, targetId, Date.now())) return;
      const result = agentTapReducer(agentTapState.current, {
        type: "tap",
        agentId: targetId,
        at: Date.now(),
      });
      agentTapState.current = result.state;
      if (agentTapTimer.current) {
        clearTimeout(agentTapTimer.current);
        agentTapTimer.current = null;
      }
      runAgentTapActions(result.actions);
      if (result.state.pendingAt !== null) {
        agentTapTimer.current = setTimeout(
          () => {
            const elapsed = agentTapReducer(agentTapState.current, {
              type: "window-elapsed",
              at: Date.now(),
            });
            agentTapState.current = elapsed.state;
            runAgentTapActions(elapsed.actions);
            agentTapTimer.current = null;
          },
          Math.max(0, DOUBLE_TAP_WINDOW_MS - (Date.now() - result.state.pendingAt)),
        );
      }
    },
    [runAgentTapActions],
  );

  const handleAgentLongPress = useCallback(
    (targetId: string) => {
      suppressTapUntil.current = suppressTarget(suppressTapUntil.current, targetId, Date.now());
      if (agentTapTimer.current) {
        clearTimeout(agentTapTimer.current);
        agentTapTimer.current = null;
      }
      const result = agentTapReducer(agentTapState.current, {
        type: "long-press",
        agentId: targetId,
      });
      agentTapState.current = result.state;
      runAgentTapActions(result.actions);
    },
    [runAgentTapActions],
  );

  useEffect(
    () => () => {
      if (agentTapTimer.current) clearTimeout(agentTapTimer.current);
    },
    [],
  );

  const handleAddTap = useCallback(() => {
    const pinned = pinnedAgentIds.includes(agentId);
    const result = addTapReducer(addTap, { type: "tap", at: Date.now(), pinned });
    setAddTap(result.state);
    if (result.action.kind === "toggle-pin") {
      togglePin(agentId, result.action.pinned);
      if (addTapTimer.current) {
        clearTimeout(addTapTimer.current);
        addTapTimer.current = null;
      }
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => {
        setAddTap((current) => addTapReducer(current, { type: "feedback-elapsed" }).state);
      }, 1400);
      return;
    }
    if (result.state.pendingAt !== null) {
      if (addTapTimer.current) clearTimeout(addTapTimer.current);
      addTapTimer.current = setTimeout(() => {
        setAddTap((current) => {
          const elapsed = addTapReducer(current, { type: "window-elapsed", at: Date.now() });
          if (elapsed.action.kind === "open-sheet") setSheetOpen(true);
          return elapsed.state;
        });
        addTapTimer.current = null;
      }, DOUBLE_TAP_WINDOW_MS);
    }
  }, [addTap, pinnedAgentIds, agentId, togglePin]);

  useEffect(
    () => () => {
      if (addTapTimer.current) clearTimeout(addTapTimer.current);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    },
    [],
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
      {shouldShowHealthLine(followingRowStyle) ? (
        <FollowingHealthLine
          agents={tierAgents}
          tier={tier}
          onTierPress={handleTierPress}
          onOpenAgent={openChip}
          theme={theme}
        />
      ) : null}
      {followingLayout === "compact" ? (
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
                  onPress={handleAgentTap}
                  onLongPress={handleAgentLongPress}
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
                onPress={handleAddTap}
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
              onPress={() => setCompactExpanded((current) => !current)}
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
      ) : followingLayout === "ultra" ? (
        <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ flex: 1, flexDirection: "row", gap: 2 }}>
            {ultraSegments.map((segment) => (
              <Pressable
                key={segment.agentId}
                onPress={() => handleAgentTap(segment.agentId)}
                onLongPress={() => handleAgentLongPress(segment.agentId)}
                style={{
                  flex: 1,
                  height: 10,
                  borderRadius: 999,
                  backgroundColor: toneColor(cardToneForRing(segment.tone), theme.colors),
                }}
              />
            ))}
          </View>
          <Pressable
            accessibilityLabel="Add agents"
            onPress={handleAddTap}
            style={{
              width: 24,
              height: 24,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.colors.border,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: theme.colors.foregroundMuted }}>+</Text>
          </Pressable>
        </View>
      ) : followingLayout === "live" ? (
        <View style={{ minHeight: 52, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              {liveWindow.visible.map((entry, index) => (
                <Pressable
                  key={entry.id}
                  onPress={() => handleAgentTap(entry.id)}
                  onLongPress={() => handleAgentLongPress(entry.id)}
                  style={{ marginLeft: index === 0 ? 0 : -8, zIndex: 10 - index }}
                >
                  <StatusAvatar
                    tone={mapAgentStatus(entry).tone}
                    theme={theme}
                    label={agentInitials(entry.title?.trim() || entry.id).slice(0, 1)}
                    size={26}
                  />
                </Pressable>
              ))}
              {liveWindow.overflow > 0 ? (
                <View
                  style={{
                    marginLeft: -8,
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    backgroundColor: theme.colors.surface2,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.tiny }}>
                    +{liveWindow.overflow}
                  </Text>
                </View>
              ) : null}
              <Pressable
                accessibilityLabel="Add agents"
                onPress={handleAddTap}
                style={{
                  marginLeft: 4,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  borderWidth: 1,
                  borderStyle: "dashed",
                  borderColor: theme.colors.border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: theme.colors.foregroundMuted }}>+</Text>
              </Pressable>
            </View>
            <Pressable
              onPress={() => setLiveExpanded((current) => !current)}
              style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <StatusDot tone={liveLineTone} theme={theme} />
              <Text
                numberOfLines={1}
                style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.caption, flex: 1 }}
              >
                {liveLine.text}
              </Text>
            </Pressable>
          </View>
          {liveExpanded ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                {followingAgents.map((entry) => (
                  <FollowedAgentChip
                    key={entry.id}
                    agent={entry}
                    currentWorkspaceId={workspaceKey}
                    tier={tier}
                    open={expandedAgentIds.includes(entry.id)}
                    lastSeen={lastSeenByAgent[entry.id] ?? null}
                    theme={theme}
                    onPress={handleAgentTap}
                    onLongPress={handleAgentLongPress}
                    onSeen={markSeen}
                  />
                ))}
              </View>
            </ScrollView>
          ) : null}
        </View>
      ) : (
        <>
          {followingRowStyle !== "detailed" ? (
            <View style={{ alignItems: "flex-end" }}>
              <FollowingTierControl tier={tier} onTierPress={handleTierPress} theme={theme} />
            </View>
          ) : null}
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
                onPress={handleAgentTap}
                onLongPress={handleAgentLongPress}
                onSeen={markSeen}
              />
            ))}
            <Pressable
              onPress={handleAddTap}
              style={{ width: 68, alignItems: "center", gap: 2 }}
            >
              <StatusAvatar
                tone="muted"
                theme={theme}
                label="+"
                size={44}
                filled={sheetOpen}
              />
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.small }}>Add</Text>
            </Pressable>
          </ScrollView>
        </>
      )}
          {addTap.feedback ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.small }}>
          {addTap.feedback === "pinned" ? "Pinned to Main" : "Unpinned"}
        </Text>
      ) : null}

      {expandedAgentIds.map((expandedAgentId) => (
        <CardErrorBoundary
          key={expandedAgentId}
          agentId={expandedAgentId}
          fallback={
            <CardFallback
              agentName={
                agents.find((entry) => entry.id === expandedAgentId)?.title?.trim() ||
                expandedAgentId
              }
              theme={theme}
              onClose={() => closeCard(expandedAgentId)}
            />
          }
        >
            <FollowedAgentCard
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
        </CardErrorBoundary>
      ))}

      {shouldMountSheet(sheetOpen) ? (
      <Modal open onOpenChange={setSheetOpen} title={SEND_SHEET_TITLE}>
        <Modal.Content scrollable={false}>
          <View style={{ flex: 1, minHeight: 0, gap: 8 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                paddingHorizontal: 8,
              }}
            >
              <Icon name="Search" size={13} color={theme.colors.foregroundMuted} />
              <TextInput
                value={sheetQuery}
                onChangeText={setSheetQuery}
                placeholder="Search agents"
                placeholderTextColor={theme.colors.foregroundMuted}
                style={{ flex: 1, color: theme.colors.foreground, paddingVertical: 7 }}
              />
            </View>

            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {(
                [
                  [idleOnly, () => setIdleOnly((value) => !value), `All idle · ${sendModel.idleCount}`],
                  [
                    unreachableOnly,
                    () => setUnreachableOnly((value) => !value),
                    `Unreachable · ${sendModel.unreachableCount}`,
                  ],
                ] as Array<[boolean, () => void, string]>
              ).map(([active, onPress, label]) => (
                <Pressable
                  key={label}
                  onPress={onPress}
                  style={{
                    paddingVertical: 4,
                    paddingHorizontal: 9,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: active ? theme.colors.accent : theme.colors.border,
                    backgroundColor: active ? theme.colors.surface2 : "transparent",
                  }}
                >
                  <Text
                    style={{
                      color: active ? theme.colors.accent : theme.colors.foregroundMuted,
                      fontSize: textStyles(theme).sizes.caption,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView style={{ flex: 1, minHeight: 0 }}>
              {sendModel.suggested.length > 0 ? (
                <View style={{ gap: 3, marginBottom: 8 }}>
                  <Text style={textStyles(theme).sectionTitle}>Suggested</Text>
                  {sendModel.suggested.map((entry) => {
                    const active = sheetSelectedIds.includes(entry.id);
                    const status = mapAgentStatus(entry);
                    return (
                      <Pressable
                        key={entry.id}
                        onPress={() =>
                          setSheetSelectedIds((current) => toggleSelection(current, entry.id))
                        }
                        style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 5 }}
                      >
                        <View
                          style={{
                            width: 16,
                            height: 16,
                            borderRadius: 4,
                            borderWidth: 1,
                            borderColor: active ? theme.colors.accent : theme.colors.border,
                            backgroundColor: active ? theme.colors.accent : "transparent",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {active ? (
                            <Icon name="Check" size={10} color={theme.colors.accentForeground} />
                          ) : null}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={textStyles(theme).body} numberOfLines={1}>
                            {entry.name}
                          </Text>
                          <Text style={textStyles(theme).mutedSmall} numberOfLines={1}>
                            {entry.workspaceName}
                          </Text>
                        </View>
                        <StatusDot tone={status.tone} theme={theme} />
                        <Text style={textStyles(theme).mutedSmall}>
                          {formatRelativeTime(entry.lastUserMessageAt, new Date()).replace(" ago", "")}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <Text style={textStyles(theme).sectionTitle}>Workspaces</Text>
              {sendModel.workspaces.map((workspace) => {
                const workspaceKeyForGroup = workspace.workspaceId ?? "unknown";
                return (
                  <View key={workspaceKeyForGroup} style={{ gap: 2, marginBottom: 8 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                      <Pressable
                        onPress={() =>
                          setSheetSelectedIds((current) => toggleWorkspaceSelection(current, workspace))
                        }
                      >
                        <View
                          style={{
                            width: 16,
                            height: 16,
                            borderRadius: 4,
                            borderWidth: 1,
                            borderColor:
                              workspace.selectableIds.length > 0 &&
                              workspace.selectedCount === workspace.selectableIds.length
                                ? theme.colors.accent
                                : theme.colors.border,
                            backgroundColor:
                              workspace.selectableIds.length > 0 &&
                              workspace.selectedCount === workspace.selectableIds.length
                                ? theme.colors.accent
                                : "transparent",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {workspace.selectableIds.length > 0 &&
                          workspace.selectedCount === workspace.selectableIds.length ? (
                            <Icon name="Check" size={10} color={theme.colors.accentForeground} />
                          ) : null}
                        </View>
                      </Pressable>
                      <Icon name="Folder" size={12} color={theme.colors.foregroundMuted} />
                      <Text style={textStyles(theme).body} numberOfLines={1}>
                        {workspace.workspaceName}
                      </Text>
                      {workspace.isCurrent ? (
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
                      <Text style={[textStyles(theme).mutedSmall, { flex: 1 }]}>
                        {workspace.busyCount} busy
                      </Text>
                      <Pressable
                        onPress={() =>
                          setCollapsedWorkspaceIds((current) =>
                            current.includes(workspaceKeyForGroup)
                              ? current.filter((id) => id !== workspaceKeyForGroup)
                              : [...current, workspaceKeyForGroup],
                          )
                        }
                      >
                        <Icon
                          name={workspace.collapsed ? "ChevronRight" : "ChevronDown"}
                          size={12}
                          color={theme.colors.foregroundMuted}
                        />
                      </Pressable>
                    </View>

                    {workspace.collapsed
                      ? null
                      : workspace.agents.map((entry) => {
                          const active = sheetSelectedIds.includes(entry.id);
                          const disabled = entry.unreachable || entry.isCurrent;
                          const status = mapAgentStatus(entry);
                          const relative = formatRelativeTime(
                            entry.lastUserMessageAt,
                            new Date(),
                          ).replace(" ago", "");
                          const statusLabel = entry.unreachable
                            ? "Unreachable"
                            : entry.status === "running" || entry.status === "initializing"
                              ? `Busy ${relative}`
                              : entry.status === "idle"
                                ? "Idle"
                                : "Error";
                          return (
                            <Pressable
                              key={entry.id}
                              disabled={disabled}
                              onPress={() =>
                                setSheetSelectedIds((current) =>
                                  toggleSelection(current, entry.id),
                                )
                              }
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 6,
                                paddingVertical: 5,
                                paddingLeft: 21,
                                opacity: disabled ? 0.55 : 1,
                              }}
                            >
                              <View
                                style={{
                                  width: 16,
                                  height: 16,
                                  borderRadius: 4,
                                  borderWidth: 1,
                                  borderColor: active ? theme.colors.accent : theme.colors.border,
                                  backgroundColor: active ? theme.colors.accent : "transparent",
                                  alignItems: "center",
                                  justifyContent: "center",
                                }}
                              >
                                {active ? (
                                  <Icon name="Check" size={10} color={theme.colors.accentForeground} />
                                ) : null}
                              </View>
                              <Text style={[textStyles(theme).body, { flex: 1 }]} numberOfLines={1}>
                                {entry.name}
                              </Text>
                              {entry.isCurrent ? (
                                <View
                                  style={{
                                    paddingHorizontal: 6,
                                    paddingVertical: 1,
                                    borderRadius: 999,
                                    backgroundColor: theme.colors.surface2,
                                  }}
                                >
                                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.tiny }}>
                                    This chat
                                  </Text>
                                </View>
                              ) : null}
                              <StatusDot tone={status.tone} theme={theme} />
                              <Text
                                style={{
                                  color: entry.unreachable
                                    ? theme.colors.statusDanger
                                    : theme.colors.foregroundMuted,
                                  fontSize: textStyles(theme).sizes.caption,
                                }}
                              >
                                {statusLabel}
                              </Text>
                            </Pressable>
                          );
                        })}
                  </View>
                );
              })}
            </ScrollView>

            <Text style={textStyles(theme).mutedSmall}>
              Tap agents or a workspace checkbox
            </Text>

            <Text style={textStyles(theme).mutedSmall}>
              {sheetPinNote ?? "Selected agents are added to Main."}
            </Text>

            <TextInput
              value={sheetMessage}
              onChangeText={setSheetMessage}
              onKeyPress={(event) => {
                if (event.nativeEvent.key === "Escape") setSheetOpen(false);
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
              disabled={sheetSelectedIds.length === 0}
              onPress={() => void applySheet()}
              style={{
                alignItems: "center",
                paddingVertical: 9,
                borderRadius: 8,
                backgroundColor:
                  sheetSelectedIds.length === 0
                    ? theme.colors.surface2
                    : theme.colors.accent,
              }}
            >
              <Text
                style={{
                  color:
                    sheetSelectedIds.length === 0
                      ? theme.colors.foregroundMuted
                      : theme.colors.accentForeground,
                  fontWeight: "600",
                  fontSize: textStyles(theme).sizes.body,
                }}
              >
                {sendModel.buttonLabel}
              </Text>
            </Pressable>

            {sheetResults.length > 0 ? (
              <View style={{ gap: 2 }}>
                {sheetResults.map((row) => (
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
        </Modal.Content>
      </Modal>
      ) : null}
    </View>
  );
}
