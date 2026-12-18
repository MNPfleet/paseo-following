import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { useAgent, usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { settingsRpc } from "@getpaseo/plugin";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import {
  PICKER_SETTINGS_ID,
  lastPickedFor,
  pickerSettings,
  withLastPicked,
} from "../shared/settings";
import {
  buildPickerGroups,
  flattenPickerRows,
  groupPickerSections,
  pickerEmptyState,
  formatRelativeTime,
  replyTargetFor,
  rowSeat,
  toggleIncludeAll,
  type PickerAgentSeat,
  type PickerRow,
} from "./picker-model";
import {
  clearSelectedTarget,
  getSelectedTarget,
  setSelectedTarget,
  subscribeSelectedTarget,
} from "./target-selection";

function useSelectedTarget(agentId: string) {
  return useSyncExternalStore(
    useCallback((listener: () => void) => subscribeSelectedTarget(agentId, listener), [agentId]),
    useCallback(() => getSelectedTarget(agentId), [agentId]),
    useCallback(() => getSelectedTarget(agentId), [agentId]),
  );
}

function TargetPicker({ agentId, workspaceId, close, theme }: PluginComposerPillPopoverProps) {
  const paseo = usePaseo();
  const [agents, setAgents] = useState<AliasAgent[]>([]);
  const [workspaceNames, setWorkspaceNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeAll, setIncludeAll] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [highlight, setHighlight] = useState(0);
  const settings = useSettings(pickerSettings);
  const writeSettings = useRpc(settingsRpc(PICKER_SETTINGS_ID).write);
  const currentAgent = useAgent(agentId);
  const parentId = currentAgent?.parentAgentId ?? null;
  const parentAgent = useAgent(parentId ?? "");
  const selected = useSelectedTarget(agentId);
  const preselected = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [agentList, workspaceList] = await Promise.all([
          paseo.agents.list({ filter: { includeArchived: false, includeBackground: true } }),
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
  }, [paseo]);

  const parentSeat = useMemo<PickerAgentSeat | null>(() => {
    if (!parentAgent || !parentId || parentAgent.id !== parentId) return null;
    return {
      agentId: parentAgent.id,
      name: parentAgent.title ?? parentAgent.id,
      status: parentAgent.status,
      workspaceId: parentAgent.workspaceId,
      workspaceName: workspaceNames[parentAgent.workspaceId] ?? null,
      lastUserMessageAt: parentAgent.lastActivityAt,
    };
  }, [parentAgent, parentId, workspaceNames]);

  const quickReply = replyTargetFor(currentAgent, parentSeat);
  const groups = useMemo(
    () =>
      buildPickerGroups(
        agents,
        { currentWorkspaceId: workspaceId, includeAllWorkspaces: includeAll, currentAgentId: agentId },
        query,
      ),
    [agents, workspaceId, includeAll, agentId, query],
  );
  const sections = useMemo(
    () => groupPickerSections(groups, workspaceId),
    [groups, workspaceId],
  );
  const rows = useMemo(
    () => flattenPickerRows(sections, expanded, 20, quickReply),
    [sections, expanded, quickReply],
  );
  const displayRows = useMemo(() => {
    const items: Array<
      | { kind: "header"; workspaceId: string | null; workspaceName: string; isCurrent: boolean }
      | { kind: "row"; row: PickerRow; index: number }
    > = [];
    let previousWorkspace: string | null | undefined;
    rows.forEach((row, index) => {
      if (includeAll && row.kind !== "reply") {
        const workspaceIdOfRow =
          row.kind === "group" ? row.group.primary.workspaceId : row.seat.workspaceId;
        if (workspaceIdOfRow !== previousWorkspace) {
          const workspaceName =
            (row.kind === "group"
              ? row.group.primary.workspaceName
              : row.seat.workspaceName) ?? "Unknown workspace";
          items.push({
            kind: "header",
            workspaceId: workspaceIdOfRow,
            workspaceName,
            isCurrent: workspaceIdOfRow === workspaceId,
          });
          previousWorkspace = workspaceIdOfRow;
        }
      }
      items.push({ kind: "row", row, index });
    });
    return items;
  }, [rows, includeAll, workspaceId]);
  const emptyState = pickerEmptyState(includeAll, query);

  useEffect(() => {
    setHighlight(0);
  }, [query, includeAll]);

  useEffect(() => {
    setHighlight((current) => Math.min(current, Math.max(0, rows.length - 1)));
  }, [rows.length]);

  useEffect(() => {
    if (preselected.current || loading || settings.status !== "ready") return;
    preselected.current = true;
    const remembered = lastPickedFor(settings.values, workspaceId);
    if (!remembered) return;
    const all = buildPickerGroups(
      agents,
      { currentWorkspaceId: workspaceId, includeAllWorkspaces: true, currentAgentId: agentId },
      "",
    );
    const group = all.find((candidate) => candidate.seats.some((seat) => seat.agentId === remembered));
    const seat = group?.seats.find((candidate) => candidate.agentId === remembered);
    if (!seat) return;
    if (!getSelectedTarget(agentId)) setSelectedTarget(agentId, seat);
    const rowIndex = flattenPickerRows(
      groupPickerSections(all, workspaceId),
      new Set(),
      20,
      quickReply,
    ).findIndex((row) => row.kind === "group" && row.group.key === group?.key);
    if (rowIndex >= 0) setHighlight(rowIndex);
  }, [loading, settings, agents, workspaceId, agentId, quickReply]);

  const choose = useCallback(
    (seat: PickerAgentSeat) => {
      setSelectedTarget(agentId, seat);
      if (settings.status === "ready") {
        void writeSettings({
          revision: settings.revision,
          values: withLastPicked(settings.values, workspaceId, seat.agentId),
        }).catch(() => {
          // A conflicted write is retried the next time the picker opens.
        });
      }
      close();
    },
    [agentId, settings, writeSettings, workspaceId, close],
  );

  const onKeyPress = useCallback(
    (event: { nativeEvent: { key: string } }) => {
      const key = event.nativeEvent.key;
      if (key === "Enter") {
        const row = rows[highlight];
        if (row) choose(rowSeat(row));
      } else if (key === "ArrowDown") {
        setHighlight((current) => Math.min(current + 1, rows.length - 1));
      } else if (key === "ArrowUp") {
        setHighlight((current) => Math.max(current - 1, 0));
      } else if (key === "ArrowRight" || key === "ArrowLeft") {
        const row = rows[highlight];
        if (row?.kind === "group" && row.group.count > 1) {
          setExpanded((current) => {
            const next = new Set(current);
            if (key === "ArrowRight") next.add(row.group.key);
            else next.delete(row.group.key);
            return next;
          });
        }
      }
    },
    [rows, highlight, choose],
  );

  const muted = { color: theme.colors.foregroundMuted };
  const rowStyle = (index: number) => ({
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: index === highlight ? theme.colors.surface2 : "transparent",
    gap: 2,
  });

  const renderRow = (row: PickerRow, index: number) => {
    if (row.kind === "reply") {
      return (
        <Pressable key="reply" style={rowStyle(index)} onPress={() => choose(row.seat)}>
          <Text style={{ color: theme.colors.foreground, fontWeight: "600" }}>
            Reply to last agent that messaged me
          </Text>
          <Text style={muted}>
            {row.seat.name} · {row.seat.status}
          </Text>
        </Pressable>
      );
    }
    if (row.kind === "seat") {
      return (
        <Pressable key={`seat:${row.seat.agentId}`} style={rowStyle(index)} onPress={() => choose(row.seat)}>
          <Text style={{ color: theme.colors.foreground, paddingLeft: 16 }}>
            ↳ {row.seat.name} · {row.seat.status}
          </Text>
          <Text style={[muted, { paddingLeft: 16 }]}>
            {row.seat.workspaceName ?? "unknown workspace"} ·{" "}
            {formatRelativeTime(row.seat.lastUserMessageAt, new Date())}
          </Text>
        </Pressable>
      );
    }
    const group = row.group;
    return (
      <View key={`group:${group.key}`} style={rowStyle(index)}>
        <Pressable onPress={() => choose(group.primary)}>
          <Text style={{ color: theme.colors.foreground, fontWeight: "600" }}>
            {group.name}
            {group.count > 1 ? ` ×${group.count}` : ""}
          </Text>
          <Text style={muted}>
            {formatRelativeTime(group.lastUserMessageAt, new Date())} ·{" "}
            {group.workspaceName ?? "unknown workspace"} · {group.primary.status}
          </Text>
        </Pressable>
        {group.count > 1 ? (
          <Pressable
            onPress={() =>
              setExpanded((current) => {
                const next = new Set(current);
                if (next.has(group.key)) next.delete(group.key);
                else next.add(group.key);
                return next;
              })
            }
          >
            <Text style={{ color: theme.colors.accent ?? theme.colors.foreground, fontSize: 12 }}>
              {expanded.has(group.key) ? "Hide seats" : `Show ${group.count} seats`}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, minHeight: 0, gap: 10 }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        onKeyPress={onKeyPress}
        placeholder="Search agents"
        autoFocus
        style={{
          color: theme.colors.foreground,
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 8,
          paddingHorizontal: 10,
          paddingVertical: 8,
        }}
      />
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Include all workspaces"
        accessibilityState={{ checked: includeAll }}
        onPress={() => setIncludeAll((current) => toggleIncludeAll(current))}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          paddingVertical: 8,
          paddingHorizontal: 10,
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 8,
          backgroundColor: theme.colors.surface1,
        }}
      >
        <View style={{ flexShrink: 1 }}>
          <Text style={{ color: theme.colors.foreground, fontWeight: "600" }}>
            Include all workspaces
          </Text>
          <Text style={[muted, { fontSize: 12 }]}>
            {includeAll ? "Showing agents from every workspace" : "Showing this workspace only"}
          </Text>
        </View>
        <View
          style={{
            width: 38,
            height: 22,
            borderRadius: 11,
            padding: 2,
            justifyContent: "center",
            alignItems: includeAll ? "flex-end" : "flex-start",
            backgroundColor: includeAll ? theme.colors.accent : theme.colors.surface2,
            borderWidth: 1,
            borderColor: includeAll ? theme.colors.accent : theme.colors.border,
          }}
        >
          <View
            style={{
              width: 16,
              height: 16,
              borderRadius: 8,
              backgroundColor: includeAll
                ? theme.colors.accentForeground
                : theme.colors.foregroundMuted,
            }}
          />
        </View>
      </Pressable>
      {loading ? (
        <Text style={muted}>Loading agents…</Text>
      ) : error ? (
        <Text style={{ color: theme.colors.statusDanger }}>{error}</Text>
      ) : rows.length === 0 ? (
        <View style={{ gap: 8, paddingVertical: 4 }}>
          <Text style={muted}>{emptyState.message}</Text>
          {emptyState.actionLabel ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setIncludeAll(true)}
              style={{
                alignSelf: "flex-start",
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 8,
                backgroundColor: theme.colors.accent,
              }}
            >
              <Text style={{ color: theme.colors.accentForeground, fontWeight: "600" }}>
                {emptyState.actionLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <ScrollView style={{ flex: 1, minHeight: 0 }}>
          {displayRows.map((item, index) =>
            item.kind === "header" ? (
              <Text
                key={`workspace:${item.workspaceId ?? "unknown"}:${index}`}
                style={{
                  color: theme.colors.foregroundMuted,
                  fontSize: 12,
                  fontWeight: "600",
                  paddingTop: 8,
                  paddingBottom: 2,
                  paddingHorizontal: 8,
                }}
              >
                {item.workspaceName}
                {item.isCurrent ? " · this workspace" : ""}
              </Text>
            ) : (
              renderRow(item.row, item.index)
            ),
          )}
        </ScrollView>
      )}
      {selected ? (
        <Pressable
          onPress={() => {
            clearSelectedTarget(agentId);
            close();
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted }}>Clear target</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ToTargetPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const target = useSelectedTarget(agentId);
  return (
    <ComposerPill
      icon="send"
      label={target ? `To: ${target.name}` : "To: pick target"}
      title={
        target
          ? `Routing to ${target.name}${target.workspaceName ? ` in ${target.workspaceName}` : ""}`
          : "Choose the agent /to should send to"
      }
      onPress={() => openPopover((props) => <TargetPicker {...props} />)}
    />
  );
}
