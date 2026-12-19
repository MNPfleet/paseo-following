import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import {
  openExternalUrl,
  useAgent,
  usePaseo,
  useRpc,
  useSettings,
} from "@getpaseo/plugin/client";
import { settingsRpc } from "@getpaseo/plugin";
import { TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { receiptDeepLink } from "../shared/receipt";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import {
  PICKER_SETTINGS_ID,
  pickerSettings,
  withPinned,
} from "../shared/settings";
import {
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
}: {
  agent: AliasAgent;
  hostId: string;
  theme: PluginChatFooterItemProps["theme"];
  pinned: boolean;
  onTogglePin(agentId: string, pinned: boolean): void;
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
      <Pressable onPress={() => setExpanded((current) => !current)}>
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
  const currentAgent = useAgent(agentId, (snapshot) => ({ background: snapshot.background }));
  const settings = useSettings(pickerSettings);
  const writeSettings = useRpc(settingsRpc(PICKER_SETTINGS_ID).write);
  const [agents, setAgents] = useState<AliasAgent[]>([]);
  const [adding, setAdding] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");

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
  const followedIds = resolution.followed.map((agent) => agent.id);
  const pickerOptions = useMemo(
    () => footerPickerOptions(agents, pickerQuery, followedIds),
    [agents, pickerQuery, followedIds],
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

  if (currentAgent?.background) return null;

  return (
    <View style={{ gap: 6, paddingVertical: 6 }}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600" }}>
        FOLLOWING
      </Text>
      {resolution.followed.map((agent) => (
        <FollowedAgentCard
          key={agent.id}
          agent={agent}
          hostId={host.id}
          theme={theme}
          pinned={pinnedAgentIds.includes(agent.id)}
          onTogglePin={togglePin}
        />
      ))}
      {resolution.overflow > 0 ? (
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
      ) : (
        <Pressable onPress={() => setAdding(true)}>
          <Text style={{ color: theme.colors.accent, fontSize: 12 }}>Add agent</Text>
        </Pressable>
      )}
    </View>
  );
}
