import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import {
  openExternalUrl,
  useAgent,
  usePaseo,
  useRpc,
  useSettings,
} from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { renderSpeechRpc } from "../shared/contracts";
import { receiptDeepLink } from "../shared/receipt";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import {
  footerCompactFor,
  openAgentIdsFor,
  PICKER_SETTINGS_ID,
  pickerSettings,
  withFooterCompact,
  withLastSeenReply,
  withOpenAgentIds,
  withPinned,
} from "../shared/settings";
import {
  buildFooterChips,
  closeExpandedCard,
  footerPickerOptions,
  hasUnreadReply,
  latestAgentReplyTimestamp,
  mapAgentStatus,
  pressChip,
  pressFooterToggle,
  resolveFollowedAgents,
  timelineMessages,
  timelineEntryFromEvent,
  timelineEventAction,
  visibleFooterChips,
  type CardStatusTone,
  type ChatTimelineEntry,
} from "./footer-model";
import { formatRelativeTime } from "./picker-model";
import { StatusAvatar, StatusDot, toneColor } from "./status-avatar";
import { useTimelineTail } from "./use-timeline-tail";
import {
  pressReadAloud,
  readAloudLabel,
  readAloudLoaded,
  type ReadAloudState,
} from "./read-aloud";
import { summarizeReply } from "./reply-summary";

type PlayAudio = (source: { base64: string; mimeType: string }) => Promise<void>;


function FollowedAgentCard({
  agent,
  hostId,
  theme,
  pinned,
  onTogglePin,
  onCollapse,
  onReplySeen,
  playAudio,
}: {
  agent: AliasAgent;
  hostId: string;
  theme: PluginChatFooterItemProps["theme"];
  pinned: boolean;
  onTogglePin(agentId: string, pinned: boolean): void;
  onCollapse?: () => void;
  onReplySeen?: (timestamp: string) => void;
  playAudio: PlayAudio;
}) {
  const paseo = usePaseo();
  const renderSpeech = useRpc(renderSpeechRpc);
  const [readState, setReadState] = useState<ReadAloudState>("idle");
  const [readError, setReadError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { entries, error } = useTimelineTail(agent.id, expanded ? 40 : 6);
  const live = useAgent(agent.id, (snapshot) => ({
    status: snapshot.status,
    requiresAttention: snapshot.requiresAttention,
    lastActivityAt: snapshot.lastActivityAt,
  }));

  const status = mapAgentStatus(live ?? agent);
  const cardMessages = useMemo(
    () => timelineMessages(entries, agent.title ?? agent.id),
    [entries, agent.title, agent.id],
  );
  const messages = useMemo(
    () => cardMessages.slice(-(expanded ? 20 : 2)),
    [cardMessages, expanded],
  );
  const reply = useMemo(
    () => [...cardMessages].reverse().find((message) => message.role === "agent") ?? null,
    [cardMessages],
  );
  const summary = reply ? summarizeReply(reply.text) : null;
  const lastTimestamp = entries[entries.length - 1]?.timestamp ?? live?.lastActivityAt ?? null;
  const relative = formatRelativeTime(lastTimestamp, new Date());

  const readAloud = useCallback(async () => {
    if (!summary?.headline || readState !== "idle") return;
    setReadError(null);
    setReadState((current) => pressReadAloud(current));
    try {
      const text = [summary.headline, ...summary.bullets].join(". ");
      const audio = await renderSpeech({ text });
      setReadState((current) => readAloudLoaded(current));
      await playAudio(audio);
    } catch (speechError) {
      setReadError(
        speechError instanceof Error && speechError.message
          ? speechError.message
          : "Could not read this summary aloud.",
      );
    } finally {
      setReadState("idle");
    }
  }, [summary, readState, renderSpeech, playAudio]);

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 8,
        padding: 8,
        gap: 4,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            onCollapse
              ? `Close ${agent.title?.trim() || agent.id} card`
              : closed
                ? `Open ${agent.title?.trim() || agent.id} card`
                : `Close ${agent.title?.trim() || agent.id} card`
          }
          onPress={() => {
            if (onCollapse) onCollapse();
            else setClosed((current) => !current);
          }}
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            marginLeft: -10,
          }}
        >
          <View
            style={{
              width: 18,
              height: 18,
              borderRadius: 9,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <StatusDot tone={status.tone} theme={theme} />
          </View>
        </Pressable>
        <Text
          style={{ color: theme.colors.foreground, fontWeight: "600", flex: 1 }}
          numberOfLines={1}
        >
          {agent.title?.trim() || agent.id}
        </Text>
      </View>

      {closed ? null : (
        <>
      <Pressable
        accessibilityLabel={expanded ? "Collapse message tail" : "Expand message tail"}
        onPress={() => setExpanded((current) => !current)}
        style={{ gap: 4 }}
      >
        {error ? (
          <Text style={{ color: theme.colors.statusDanger, fontSize: 11 }}>{error}</Text>
        ) : summary?.headline ? (
          <View style={{ gap: 2 }}>
            <Text
              style={{ color: theme.colors.foreground, fontWeight: "700", fontSize: 12 }}
              numberOfLines={1}
            >
              {summary.headline}
            </Text>
            {summary.bullets.map((bullet, index) => (
              <Text
                key={`${index}:${bullet}`}
                style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}
                numberOfLines={1}
              >
                • {bullet}
              </Text>
            ))}
          </View>
        ) : null}

        {expanded
          ? messages.map((message) => (
              <Text key={message.id} style={{ color: theme.colors.foreground, fontSize: 12 }}>
                <Text style={{ color: theme.colors.foregroundMuted }}>{message.speaker}: </Text>
                {message.text}
              </Text>
            ))
          : null}
      </Pressable>

      {summary?.headline ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={readAloudLabel(readState)}
          disabled={readState !== "idle"}
          onPress={() => void readAloud()}
          style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
        >
          <Icon
            name={readState === "speaking" ? "Volume2" : readState === "loading" ? "LoaderCircle" : "Volume1"}
            size={13}
            color={readState === "idle" ? theme.colors.foregroundMuted : theme.colors.accent}
          />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
            {readAloudLabel(readState)}
          </Text>
        </Pressable>
      ) : null}

      {readError ? (
        <Text style={{ color: theme.colors.statusDanger, fontSize: 11 }}>{readError}</Text>
      ) : null}

      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, flex: 1 }}>
          {status.label} · {relative}
        </Text>
        <Pressable
          onPress={() => {
            if (reply?.timestamp) onReplySeen?.(reply.timestamp);
            void openExternalUrl(receiptDeepLink(hostId, agent.id));
          }}
        >
          <Text style={{ color: theme.colors.accent, fontSize: 11 }}>Open</Text>
        </Pressable>
        <Pressable onPress={() => onTogglePin(agent.id, !pinned)}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
            {pinned ? "Unpin" : "Pin"}
          </Text>
        </Pressable>
        <Pressable onPress={() => setExpanded((current) => !current)}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
            {expanded ? "Less" : "More"}
          </Text>
        </Pressable>
      </View>
        </>
      )}
    </View>
  );
}

function FollowedAgentChip({
  agent,
  lastSeen,
  theme,
  onPress,
  onSeen,
}: {
  agent: AliasAgent;
  lastSeen: string | null;
  theme: PluginChatFooterItemProps["theme"];
  onPress(): void;
  onSeen(timestamp: string): void;
}) {
  const paseo = usePaseo();
  const live = useAgent(agent.id, (snapshot) => ({
    status: snapshot.status,
    requiresAttention: snapshot.requiresAttention,
    lastActivityAt: snapshot.lastActivityAt,
  }));
  const { entries } = useTimelineTail(agent.id, 10);
  const name = agent.title?.trim() || agent.id;
  const status = mapAgentStatus(live ?? agent);
  const unread = hasUnreadReply(entries, lastSeen, name);
  const initial = (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();

  return (
    <Pressable
      accessibilityLabel={`${name}${unread ? ", new reply" : ""}${status.label === "Needs attention" ? ", needs attention" : ""}`}
      onPress={() => {
        const latest = latestAgentReplyTimestamp(entries, name);
        if (latest && unread) onSeen(latest);
        onPress();
      }}
      style={{ alignItems: "center" }}
    >
      <StatusAvatar
        tone={status.tone}
        theme={theme}
        label={initial}
        lit={unread}
      />
    </Pressable>
  );
}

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
  const chips = useMemo(() => buildFooterChips(resolution.followed), [resolution.followed]);
  const followedIds = useMemo(
    () => resolution.followed.map((agent) => agent.id),
    [resolution.followed],
  );
  const pickerOptions = useMemo(
    () => footerPickerOptions(agents, pickerQuery, followedIds),
    [agents, pickerQuery, followedIds],
  );
  const expandedAgents = expandedAgentIds
    .map((id) => resolution.followed.find((agent) => agent.id === id))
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

  const chip = (
    key: string,
    label: string,
    tone: CardStatusTone,
    onPress: () => void,
  ) => (
    <Pressable key={key} onPress={onPress} accessibilityLabel={label} style={{ alignItems: "center" }}>
      <StatusAvatar tone={tone} theme={theme} label={label} />
    </Pressable>
  );

  return (
    <View style={{ gap: 6, paddingVertical: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600", flex: 1 }}>
          FOLLOWING
        </Text>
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
            {visibleFooterChips(chips, expandedAgentIds).map((entry) => {
              const agent = resolution.followed.find((candidate) => candidate.id === entry.agentId);
              if (!agent) return null;
              return (
                <FollowedAgentChip
                  key={entry.agentId}
                  agent={agent}
                  lastSeen={lastSeenByAgent[agent.id] ?? null}
                  theme={theme}
                  onPress={() => {
                    const next = pressChip(
                      { mode: compact ? "compact" : "full", expandedAgentIds },
                      entry.agentId,
                    );
                    updateExpanded(next.expandedAgentIds);
                  }}
                  onSeen={(timestamp) => markSeen(agent.id, timestamp)}
                />
              );
            })}
            {!adding ? chip("add", "+", "muted", () => setAdding(true)) : null}
          </ScrollView>
          {expandedAgents.map((expandedAgent) => (
            <FollowedAgentCard
              key={expandedAgent.id}
              agent={expandedAgent}
              hostId={host.id}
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
            hostId={host.id}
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
                togglePin(group.primary.agentId, true);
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
