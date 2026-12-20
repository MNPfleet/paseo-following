import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { settingsRpc } from "@getpaseo/plugin";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
  groupPickerSections,
  formatRelativeTime,
} from "./picker-model";
import { getFollowingChipCount, subscribeFollowingChipCount } from "./following-presence";
import { mapAgentStatus } from "./footer-model";
import { StatusDot } from "./status-avatar";
import {
  clearSelectedTarget,
  getSelectedTargets,
  setSelectedTarget,
  subscribeSelectedTarget,
  type SelectedTarget,
} from "./target-selection";
import { textStyles } from "./text-styles";
import { pillLabel, shouldShowToPill } from "./to-pill-model";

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
  const settings = useSettings(pickerSettings);
  const writeSettings = useRpc(settingsRpc(PICKER_SETTINGS_ID).write);
  const [agents, setAgents] = useState<AliasAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const selected = useSelectedTargets(agentId);
  const type = textStyles(theme);
  const includeBackground =
    settings.status === "ready" ? settings.values.includeBackgroundAgents : true;
  const includeClosed =
    settings.status === "ready" ? settings.values.includeClosedInPickers : false;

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
        const names = new Map(workspaceList.entries.map((entry) => [entry.id, entry.name]));
        setAgents(toAliasAgents(agentList.entries, names));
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

  const sections = useMemo(() => {
    const groups = buildPickerGroups(
      agents,
      {
        currentWorkspaceId: workspaceId,
        includeAllWorkspaces: true,
        currentAgentId: agentId,
        includeClosed,
      },
      query,
    );
    return groupPickerSections(groups, workspaceId);
  }, [agents, workspaceId, agentId, includeClosed, query]);

  const choose = useCallback(
    (target: SelectedTarget) => {
      setSelectedTarget(agentId, target);
      if (settings.status === "ready") {
        void writeSettings({
          revision: settings.revision,
          values: withLastPicked(settings.values, workspaceId, target.id),
        }).catch(() => {});
      }
      close();
    },
    [agentId, settings, writeSettings, workspaceId, close],
  );

  const remembered = settings.status === "ready" ? lastPickedFor(settings.values, workspaceId) : null;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={[type.subtitle, { flex: 1 }]}>Choose target</Text>
        <Pressable accessibilityLabel="Close target picker" hitSlop={8} onPress={close}>
          <Text style={type.muted}>×</Text>
        </Pressable>
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search agents"
        placeholderTextColor={theme.colors.foregroundMuted}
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

      {selected.length > 0 ? (
        <Pressable onPress={() => clearSelectedTarget(agentId)}>
          <Text style={type.accent}>Clear {pillLabel(selected)}</Text>
        </Pressable>
      ) : null}

      {loading ? (
        <Text style={type.muted}>Loading agents…</Text>
      ) : error ? (
        <Text style={type.danger}>{error}</Text>
      ) : sections.length === 0 ? (
        <Text style={type.muted}>No agents match.</Text>
      ) : (
        <ScrollView style={{ maxHeight: 320 }}>
          {sections.map((section) => (
            <View key={section.workspaceId ?? "unknown"} style={{ gap: 2, marginBottom: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon name="Folder" size={12} color={theme.colors.foregroundMuted} />
                <Text style={type.sectionTitle}>
                  {section.workspaceName ?? "Unnamed workspace"}
                  {section.isCurrent ? " · Here" : ""}
                </Text>
              </View>
              {section.groups.map((group) => {
                const entry = group.primary;
                const active = selected.some((target) => target.id === entry.id);
                const status = mapAgentStatus(entry);
                return (
                  <Pressable
                    key={group.key}
                    onPress={() =>
                      choose({
                        id: entry.id,
                        name: entry.name,
                        status: entry.status,
                        workspaceId: entry.workspaceId,
                        workspaceName: entry.workspaceName,
                      })
                    }
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 7,
                      paddingVertical: 6,
                      paddingHorizontal: 6,
                      borderRadius: 8,
                      backgroundColor: active ? theme.colors.surface2 : "transparent",
                    }}
                  >
                    <StatusDot tone={status.tone} theme={theme} />
                    <View style={{ flex: 1 }}>
                      <Text style={type.body} numberOfLines={1}>
                        {entry.name}
                        {group.count > 1 ? ` ×${group.count}` : ""}
                      </Text>
                      <Text style={type.mutedSmall} numberOfLines={1}>
                        {entry.status} · {entry.workspaceName ?? "Unnamed workspace"} ·{" "}
                        {formatRelativeTime(entry.lastUserMessageAt, new Date())}
                      </Text>
                    </View>
                    {active ? <Icon name="Check" size={12} color={theme.colors.accent} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>
      )}

      {remembered ? (
        <Text style={type.mutedSmall}>Last picked: {remembered}</Text>
      ) : null}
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
