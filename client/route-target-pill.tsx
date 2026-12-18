import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { usePaseo } from "@getpaseo/plugin/client";
import { Action, Combobox, ComposerPill } from "@getpaseo/plugin/client/ui";
import { useCallback, useSyncExternalStore } from "react";
import { View } from "react-native";
import { toAliasAgents } from "../shared/resolve";
import { buildTargetOptions, type TargetOption } from "./picker-model";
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

function TargetPicker({ agentId, workspaceId, close }: PluginComposerPillPopoverProps) {
  const paseo = usePaseo();
  const target = useSelectedTarget(agentId);

  const search = useCallback(
    async ({ query }: { query: string }): Promise<TargetOption[]> => {
      const [agents, workspaces] = await Promise.all([
        paseo.agents.list({
          filter: { includeArchived: false, includeBackground: true },
        }),
        paseo.workspaces.list(),
      ]);
      const workspaceNames = new Map(workspaces.entries.map((entry) => [entry.id, entry.name]));
      return buildTargetOptions(
        toAliasAgents(agents.entries, workspaceNames),
        query,
        workspaceId,
        agentId,
      );
    },
    [paseo, workspaceId, agentId],
  );

  return (
    <View style={{ gap: 12 }}>
      <Combobox<TargetOption>
        title="Target agent"
        icon="search"
        value={
          target
            ? {
                id: target.agentId,
                label: target.name,
                description: target.workspaceName ?? undefined,
              }
            : null
        }
        search={search}
        onSelect={({ item }) => {
          setSelectedTarget(agentId, {
            agentId: item.agentId,
            name: item.label,
            status: item.status,
            workspaceId: item.workspaceId,
            workspaceName: item.workspaceName,
          });
          close();
        }}
      />
      {target ? (
        <Action
          title="Clear target"
          icon="x"
          onPress={() => {
            clearSelectedTarget(agentId);
            close();
          }}
        />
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
