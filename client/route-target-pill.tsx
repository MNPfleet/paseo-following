import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { ComposerPill, Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { settingsRpc } from "@getpaseo/plugin";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { agentReplyRpc } from "../shared/contracts";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import {
  PICKER_SETTINGS_ID,
  lastPickedFor,
  pickerSettings,
  withLastPicked,
} from "../shared/settings";
import { mapAgentStatus } from "./footer-model";
import { getFollowingChipCount, subscribeFollowingChipCount } from "./following-presence";
import { broadcastResults, type BroadcastResultRow } from "./multi-picker-model";
import { requestMultiPicker } from "./multi-picker-request";
import { StatusDot } from "./status-avatar";
import {
  clearSelectedTarget,
  getSelectedTarget,
  getSelectedTargets,
  setSelectedTargets,
  subscribeSelectedTarget,
  toggleSelectedTarget,
  type SelectedTarget,
} from "./target-selection";
import {
  cycleSelection,
  idleAgentsInWorkspace,
  pillLabel,
  shouldShowToPill,
  suggestedAgents,
  suggestedSubtitle,
} from "./to-pill-model";

import { textStyles } from "./text-styles";
function toSelected(agent: AliasAgent): SelectedTarget {
  return {
    id: agent.id,
    name: agent.title?.trim() || agent.id,
    status: agent.status,
    workspaceId: agent.workspaceId ?? null,
    workspaceName: agent.workspaceName ?? null,
  };
}

function useSelectedTargets(agentId: string) {
  return useSyncExternalStore(
    useCallback((listener: () => void) => subscribeSelectedTarget(agentId, listener), [agentId]),
    useCallback(() => getSelectedTargets(agentId), [agentId]),
    useCallback(() => getSelectedTargets(agentId), [agentId]),
  );
}

function useFollowingChipCount(agentId: string) {
  return useSyncExternalStore(
    useCallback(
      (listener: () => void) => subscribeFollowingChipCount(agentId, listener),
      [agentId],
    ),
    useCallback(() => getFollowingChipCount(agentId), [agentId]),
    useCallback(() => getFollowingChipCount(agentId), [agentId]),
  );
}

function TargetPicker({ agentId, workspaceId, close, theme }: PluginComposerPillPopoverProps) {
  const paseo = usePaseo();
  const sendToAgent = useRpc(agentReplyRpc);
  const settings = useSettings(pickerSettings);
  const writeSettings = useRpc(settingsRpc(PICKER_SETTINGS_ID).write);
  const includeBackground =
    settings.status === "ready" ? settings.values.includeBackgroundAgents : true;
  const includeClosed =
    settings.status === "ready" ? settings.values.includeClosedInPickers : false;
  const suggestedCount =
    settings.status === "ready" ? settings.values.suggestedAgentCount : 3;
  const [agents, setAgents] = useState<AliasAgent[]>([]);
  const [workspaceNames, setWorkspaceNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [results, setResults] = useState<BroadcastResultRow[]>([]);
  const selected = useSelectedTargets(agentId);
  const selectedIds = selected.map((target) => target.id);
  const remembered = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [agentList, workspaceList] = await Promise.all([
          paseo.agents.list({
            filter: { includeArchived: false, includeBackground },
          }),
          paseo.workspaces.list(),
        ]);
        if (cancelled) return;
        const names: Record<string, string> = {};
        for (const workspace of workspaceList.entries) names[workspace.id] = workspace.name;
        setWorkspaceNames(names);
        setAgents(toAliasAgents(agentList.entries, new Map(Object.entries(names))));
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Could not load agents.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [paseo, includeBackground]);

  useEffect(() => {
    if (remembered.current || loading || settings.status !== "ready") return;
    remembered.current = true;
    if (selectedIds.length > 0) return;
    const last = lastPickedFor(settings.values, workspaceId);
    const agent = agents.find((candidate) => candidate.id === last);
    if (agent) setSelectedTargets(agentId, [toSelected(agent)]);
  }, [loading, settings, agents, selectedIds.length, workspaceId, agentId]);

  const suggested = useMemo(
    () => suggestedAgents(agents, workspaceId, agentId, suggestedCount, includeClosed),
    [agents, workspaceId, agentId, suggestedCount, includeClosed],
  );
  const idleHere = useMemo(
    () => idleAgentsInWorkspace(agents, workspaceId, agentId),
    [agents, workspaceId, agentId],
  );
  const suggestedIds = suggested.map((agent) => agent.id);
  const workspaceName = workspaceNames[workspaceId] ?? "Unnamed workspace";

  const choose = useCallback(
    (agent: AliasAgent) => {
      toggleSelectedTarget(agentId, toSelected(agent));
      if (settings.status === "ready" && getSelectedTarget(agentId)?.id !== agent.id) {
        void writeSettings({
          revision: settings.revision,
          values: withLastPicked(settings.values, workspaceId, agent.id),
        }).catch(() => {});
      }
    },
    [agentId, settings, writeSettings, workspaceId],
  );

  const send = useCallback(async () => {
    const text = message.trim();
    if (!text || selectedIds.length === 0) return;
    const outcomes: Record<string, { ok: boolean; error: string | null }> = {};
    for (const id of selectedIds) {
      try {
        outcomes[id] = await sendToAgent({
          fromAgentId: agentId,
          recipientId: id,
          message: text,
        });
      } catch (sendError) {
        outcomes[id] = {
          ok: false,
          error: sendError instanceof Error ? sendError.message : "Send failed.",
        };
      }
    }
    setResults(broadcastResults(selectedIds, outcomes));
    setMessage("");
  }, [message, selectedIds, sendToAgent, agentId]);

  const muted = { color: theme.colors.foregroundMuted };

  const suggestedRow = (agent: AliasAgent) => {
    const active = selectedIds.includes(agent.id);
    const status = mapAgentStatus(agent);
    return (
      <Pressable
        key={agent.id}
        onPress={() => choose(agent)}
        style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 5 }}
      >
        <StatusDot tone={status.tone} theme={theme} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: textStyles(theme).sizes.body }} numberOfLines={1}>
            {agent.title?.trim() || agent.id}
          </Text>
          <Text style={[muted, { fontSize: textStyles(theme).sizes.small }]} numberOfLines={1}>
            {suggestedSubtitle(agent, new Date())}
          </Text>
        </View>
        {active ? <Icon name="Check" size={12} color={theme.colors.accent} /> : null}
      </Pressable>
    );
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={{ color: theme.colors.foreground, fontWeight: "600", flex: 1 }}>
          Choose agents
        </Text>
        <Pressable accessibilityLabel="Close target picker" hitSlop={8} onPress={close}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.title }}>×</Text>
        </Pressable>
      </View>

      {loading ? (
        <Text style={muted}>Loading agents…</Text>
      ) : error ? (
        <Text style={{ color: theme.colors.statusDanger }}>{error}</Text>
      ) : (
        <>
          <Text style={[muted, { fontSize: textStyles(theme).sizes.small, fontWeight: "600" }]}>SUGGESTED</Text>
          {suggested.map(suggestedRow)}

          <Pressable
            onPress={() => setSelectedTargets(agentId, idleHere.map(toSelected))}
            style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 5 }}
          >
            <Icon name="Users" size={12} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foreground, fontSize: textStyles(theme).sizes.body, flex: 1 }}>
              All idle here
            </Text>
            <Text style={[muted, { fontSize: textStyles(theme).sizes.small }]}>
              {idleHere.length} agents in {workspaceName}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              requestMultiPicker(agentId);
              close();
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 5 }}
          >
            <Icon name="List" size={12} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foreground, fontSize: textStyles(theme).sizes.body, flex: 1 }}>
              All agents
            </Text>
            <Text style={[muted, { fontSize: textStyles(theme).sizes.small }]}>
              {agents.filter((agent) => agent.id !== agentId).length} ›
            </Text>
          </Pressable>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingVertical: 5,
              borderTopWidth: 1,
              borderTopColor: theme.colors.border,
            }}
          >
            <View
              style={{
                flex: 1,
                paddingVertical: 5,
                paddingHorizontal: 8,
                borderRadius: 999,
                backgroundColor: theme.colors.surface2,
              }}
            >
              <Text style={{ color: theme.colors.foreground, fontSize: textStyles(theme).sizes.caption }} numberOfLines={1}>
                {pillLabel(selected)}
              </Text>
            </View>
            <Pressable
              accessibilityLabel="Cycle to the next suggested agent"
              onPress={() => {
                const nextIds = cycleSelection(selectedIds, suggestedIds);
                setSelectedTargets(
                  agentId,
                  nextIds
                    .map((id) => agents.find((agent) => agent.id === id))
                    .filter((agent): agent is AliasAgent => Boolean(agent))
                    .map(toSelected),
                );
              }}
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
              <Text style={{ color: theme.colors.foregroundMuted }}>⇄</Text>
            </Pressable>
            {selected.length > 0 ? (
              <Pressable onPress={() => clearSelectedTarget(agentId)}>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: textStyles(theme).sizes.small }}>Clear</Text>
              </Pressable>
            ) : null}
          </View>

          <TextInput
            value={message}
            onChangeText={setMessage}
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
            disabled={selected.length === 0 || message.trim().length === 0}
            onPress={() => void send()}
            style={{
              alignItems: "center",
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor:
                selected.length === 0 || message.trim().length === 0
                  ? theme.colors.surface2
                  : theme.colors.accent,
            }}
          >
            <Text
              style={{
                color:
                  selected.length === 0 || message.trim().length === 0
                    ? theme.colors.foregroundMuted
                    : theme.colors.accentForeground,
                fontWeight: "600",
                fontSize: textStyles(theme).sizes.body,
              }}
            >
              Send
            </Text>
          </Pressable>
          {results.length > 0 ? (
            <View style={{ gap: 2 }}>
              {results.map((row) => (
                <Text
                  key={row.agentId}
                  style={{
                    color:
                      row.label === "Failed"
                        ? theme.colors.statusDanger
                        : theme.colors.foregroundMuted,
                    fontSize: textStyles(theme).sizes.small,
                  }}
                >
                  {agents.find((agent) => agent.id === row.agentId)?.title?.trim() ?? row.agentId}:{" "}
                  {row.label}
                  {row.error ? ` · ${row.error}` : ""}
                </Text>
              ))}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

export function ToTargetPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const targets = useSelectedTargets(agentId);
  const followingChips = useFollowingChipCount(agentId);
  if (!shouldShowToPill(targets.length > 0, followingChips)) return null;
  return (
    <ComposerPill
      icon="send"
      label={pillLabel(targets)}
      title={targets.length > 0 ? "Change or clear the target" : "Choose the agent /to should send to"}
      onPress={() => openPopover((props) => <TargetPicker {...props} />)}
    />
  );
}
