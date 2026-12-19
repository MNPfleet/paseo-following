import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import {
  openExternalUrl,
  useAgent,
  usePaseo,
  useRpc,
  useSettings,
} from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import { ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { receiptDeepLink } from "../shared/receipt";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import {
  footerCompactFor,
  PICKER_SETTINGS_ID,
  pickerSettings,
  withFooterCompact,
  withPinned,
} from "../shared/settings";
import {
  buildFooterChips,
  footerPickerOptions,
  latestAgentReply,
  mapAgentStatus,
  resolveFollowedAgents,
  tailMessages,
  timelineEntryFromEvent,
  timelineEventAction,
  type CardStatusTone,
  type ChatTimelineEntry,
} from "./footer-model";
import { formatRelativeTime } from "./picker-model";
import { summarizeReply } from "./reply-summary";

function toneColor(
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

function FollowedAgentCard({
  agent,
  hostId,
  theme,
  pinned,
  onTogglePin,
  onCollapse,
}: {
  agent: AliasAgent;
  hostId: string;
  theme: PluginChatFooterItemProps["theme"];
  pinned: boolean;
  onTogglePin(agentId: string, pinned: boolean): void;
  onCollapse?: () => void;
}) {
  const paseo = usePaseo();
  const live = useAgent(agent.id, (snapshot) => ({
    status: snapshot.status,
    requiresAttention: snapshot.requiresAttention,
    lastActivityAt: snapshot.lastActivityAt,
  }));
  const [entries, setEntries] = useState<ChatTimelineEntry[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const limit = useRef(6);

  const loadTail = useCallback(
    async (nextLimit: number) => {
      limit.current = nextLimit;
      try {
        const payload = await paseo.agents.ref(agent.id).timeline.refetch({
          direction: "tail",
          limit: nextLimit,
        });
        setEntries(payload.entries as unknown as ChatTimelineEntry[]);
        setError(null);
      } catch (readError) {
        setError(readError instanceof Error ? readError.message : "Could not read the timeline.");
      }
    },
    [paseo, agent.id],
  );

  useEffect(() => {
    void loadTail(limit.current);
    const subscription = paseo.agents.ref(agent.id).timeline.subscribe((event) => {
      const action = timelineEventAction(event);
      if (action === "refetch") {
        void loadTail(limit.current);
      } else if (action === "append") {
        const entry = timelineEntryFromEvent(event, new Date().toISOString());
        if (entry) setEntries((current) => [...current, entry]);
      }
    });
    void subscription.ready.catch((readyError: unknown) => {
      setError(readyError instanceof Error ? readyError.message : "Timeline subscription failed.");
    });
    return () => {
      void subscription.release();
    };
  }, [paseo, agent.id, loadTail]);

  useEffect(() => {
    void loadTail(expanded ? 40 : 6);
  }, [expanded, loadTail]);

  const status = mapAgentStatus(live ?? agent);
  const messages = tailMessages(entries, expanded ? 20 : 2, agent.title ?? agent.id);
  const reply = latestAgentReply(entries, agent.title ?? agent.id);
  const summary = reply ? summarizeReply(reply.text) : null;
  const lastTimestamp = entries[entries.length - 1]?.timestamp ?? live?.lastActivityAt ?? null;
  const relative = formatRelativeTime(lastTimestamp, new Date());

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
      <Pressable
        onPress={() => {
          if (onCollapse) onCollapse();
          else setExpanded((current) => !current);
        }}
      >
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <View
            accessibilityLabel={status.label}
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: toneColor(status.tone, theme.colors),
            }}
          />
          <Text
            style={{ color: theme.colors.foreground, fontWeight: "600", flex: 1 }}
            numberOfLines={1}
          >
            {agent.title?.trim() || agent.id}
          </Text>
        </View>
      </Pressable>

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
          {summary.moreCount > 0 ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
              +{summary.moreCount} more
            </Text>
          ) : null}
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

      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, flex: 1 }}>
          {status.label} · {relative}
        </Text>
        <Pressable onPress={() => void openExternalUrl(receiptDeepLink(hostId, agent.id))}>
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
    </View>
  );
}

export function FollowedAgentsFooter({ agentId, host, theme }: PluginChatFooterItemProps) {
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
  const [expandedAgentId, setExpandedAgentId] = useState<string | null>(null);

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
  const resolution = useMemo(
    () =>
      resolveFollowedAgents({
        currentAgentId: agentId,
        pinnedAgentIds,
        agents,
      }),
    [agentId, pinnedAgentIds, agents],
  );
  const chipSet = useMemo(() => buildFooterChips(resolution.followed), [resolution.followed]);
  const followedIds = resolution.followed.map((agent) => agent.id);
  const pickerOptions = useMemo(
    () => footerPickerOptions(agents, pickerQuery, followedIds),
    [agents, pickerQuery, followedIds],
  );
  const expandedAgent = resolution.followed.find((agent) => agent.id === expandedAgentId) ?? null;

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

  if (currentAgent?.background) return null;

  const chip = (
    key: string,
    label: string,
    tone: CardStatusTone,
    attention: boolean,
    onPress: () => void,
  ) => (
    <Pressable key={key} onPress={onPress} accessibilityLabel={label} style={{ alignItems: "center" }}>
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.colors.surface2,
          borderWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        <Text style={{ color: theme.colors.foreground, fontSize: 11, fontWeight: "700" }}>
          {label}
        </Text>
        <View
          style={{
            position: "absolute",
            right: -1,
            bottom: -1,
            width: 9,
            height: 9,
            borderRadius: 5,
            backgroundColor: toneColor(tone, theme.colors),
            borderWidth: 1,
            borderColor: theme.colors.surface0,
          }}
        />
        {attention ? (
          <View
            style={{
              position: "absolute",
              right: -3,
              top: -3,
              minWidth: 11,
              height: 11,
              borderRadius: 6,
              paddingHorizontal: 2,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.colors.statusDanger,
            }}
          >
            <Text style={{ color: theme.colors.accentForeground, fontSize: 8, fontWeight: "700" }}>
              !
            </Text>
          </View>
        ) : null}
      </View>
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
          onPress={() => setCompact(!compact)}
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
            {chipSet.chips.map((entry) =>
              chip(
                entry.agentId,
                entry.initial,
                entry.tone,
                entry.attention,
                () => setExpandedAgentId((current) => (current === entry.agentId ? null : entry.agentId)),
              ),
            )}
            {chipSet.overflow > 0
              ? chip(`overflow`, `+${chipSet.overflow}`, "muted", false, () => setCompact(false))
              : null}
            {!adding ? chip("add", "+", "muted", false, () => setAdding(true)) : null}
          </ScrollView>
          {expandedAgent ? (
            <FollowedAgentCard
              agent={expandedAgent}
              hostId={host.id}
              theme={theme}
              pinned={pinnedAgentIds.includes(expandedAgent.id)}
              onTogglePin={togglePin}
              onCollapse={() => setExpandedAgentId(null)}
            />
          ) : null}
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
