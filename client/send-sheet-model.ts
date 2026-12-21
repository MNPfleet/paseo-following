import type { AgentStatus } from "../shared/agent-status";
import { agentDisplayName, isUnreachable, normalizeAlias, type AliasAgent } from "../shared/resolve";

export interface SendAgent {
  id: string;
  name: string;
  status: AgentStatus;
  workspaceId: string | null;
  workspaceName: string;
  unreachable: boolean;
  isCurrent: boolean;
  requiresAttention: boolean;
  lastUserMessageAt: string | null;
}

export interface SendWorkspace {
  workspaceId: string | null;
  workspaceName: string;
  isCurrent: boolean;
  agents: SendAgent[];
  selectableIds: string[];
  selectedCount: number;
  busyCount: number;
  collapsed: boolean;
}

export interface SendSheetFilters {
  query: string;
  idleOnly: boolean;
  unreachableOnly: boolean;
  collapsedWorkspaceIds: readonly string[];
}

export interface SendSheetModel {
  suggested: SendAgent[];
  workspaces: SendWorkspace[];
  idleCount: number;
  unreachableCount: number;
  selectedCount: number;
  buttonLabel: string;
}

function timestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function toSendAgent(agent: AliasAgent, currentAgentId: string): SendAgent {
  const workspaceName = agent.workspaceName?.trim() || "Unnamed workspace";
  return {
    id: agent.id,
    name: agentDisplayName(agent),
    status: agent.status,
    workspaceId: agent.workspaceId ?? null,
    workspaceName,
    unreachable: isUnreachable(agent),
    isCurrent: agent.id === currentAgentId,
    requiresAttention: agent.requiresAttention === true,
    lastUserMessageAt: agent.lastUserMessageAt ?? null,
  };
}

function dedupeByName(agents: readonly AliasAgent[]): AliasAgent[] {
  const byName = new Map<string, AliasAgent>();
  for (const agent of agents) {
    if (agent.archivedAt) continue;
    const key = normalizeAlias(agentDisplayName(agent)) || agent.id;
    const existing = byName.get(key);
    if (!existing || timestamp(agent.lastUserMessageAt) > timestamp(existing.lastUserMessageAt)) {
      byName.set(key, agent);
    }
  }
  return [...byName.values()];
}

function canSelect(agent: SendAgent): boolean {
  return !agent.unreachable && !agent.isCurrent;
}

function matches(
  agent: SendAgent,
  filters: Pick<SendSheetFilters, "query" | "idleOnly" | "unreachableOnly">,
): boolean {
  const needle = normalizeAlias(filters.query);
  if (needle) {
    const haystack = `${agent.name} ${agent.workspaceName}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  if (filters.idleOnly && filters.unreachableOnly) {
    return agent.status === "idle" || agent.unreachable;
  }
  if (filters.idleOnly) return agent.status === "idle";
  if (filters.unreachableOnly) return agent.unreachable;
  return true;
}

/** One model for the merged Send to sheet: suggested, workspace groups, counts, selection. */
export function buildSendSheetModel(input: {
  agents: readonly AliasAgent[];
  currentWorkspaceId: string;
  currentAgentId: string;
  selectedIds: readonly string[];
  filters: SendSheetFilters;
  suggestedCount?: number;
  hasMessage?: boolean;
}): SendSheetModel {
  const all = dedupeByName(input.agents).map((agent) => toSendAgent(agent, input.currentAgentId));
  const idleCount = all.filter((agent) => canSelect(agent) && agent.status === "idle").length;
  const unreachableCount = all.filter((agent) => agent.unreachable).length;

  const sorted = [...all].sort(
    (a, b) =>
      Number(b.workspaceId === input.currentWorkspaceId) -
        Number(a.workspaceId === input.currentWorkspaceId) ||
      Number(b.status === "idle") - Number(a.status === "idle") ||
      timestamp(b.lastUserMessageAt) - timestamp(a.lastUserMessageAt) ||
      a.name.localeCompare(b.name),
  );
  const suggested = sorted
    .filter((agent) => canSelect(agent) && matches(agent, input.filters))
    .slice(0, input.suggestedCount ?? 3);

  const byWorkspace = new Map<string, SendWorkspace>();
  for (const agent of all.filter((candidate) => matches(candidate, input.filters))) {
    const key = agent.workspaceId ?? "__unknown__";
    let workspace = byWorkspace.get(key);
    if (!workspace) {
      workspace = {
        workspaceId: agent.workspaceId,
        workspaceName: agent.workspaceName,
        isCurrent: agent.workspaceId === input.currentWorkspaceId,
        agents: [],
        selectableIds: [],
        selectedCount: 0,
        busyCount: 0,
        collapsed: input.filters.collapsedWorkspaceIds.includes(key),
      };
      byWorkspace.set(key, workspace);
    }
    workspace.agents.push(agent);
  }

  const workspaces = [...byWorkspace.values()]
    .map((workspace) => {
      const agents = [...workspace.agents].sort((a, b) => a.name.localeCompare(b.name));
      const selectableIds = agents.filter(canSelect).map((agent) => agent.id);
      return {
        ...workspace,
        agents,
        selectableIds,
        selectedCount: selectableIds.filter((id) => input.selectedIds.includes(id)).length,
        busyCount: agents.filter(
          (agent) => agent.status === "running" || agent.status === "initializing",
        ).length,
      };
    })
    .sort(
      (a, b) =>
        Number(b.isCurrent) - Number(a.isCurrent) || a.workspaceName.localeCompare(b.workspaceName),
    );

  const selectedCount = input.selectedIds.length;
  return {
    suggested,
    workspaces,
    idleCount,
    unreachableCount,
    selectedCount,
    buttonLabel:
      selectedCount === 0
        ? "Select agents"
        : input.hasMessage
          ? `Send to ${selectedCount} agent${selectedCount === 1 ? "" : "s"}`
          : `Add ${selectedCount} agent${selectedCount === 1 ? "" : "s"}`,
  };
}

/** Workspace header checkbox: all selectable rows, or clear them. */
export function toggleWorkspaceSelection(
  selected: readonly string[],
  workspace: Pick<SendWorkspace, "selectableIds">,
): string[] {
  const allSelected =
    workspace.selectableIds.length > 0 &&
    workspace.selectableIds.every((id) => selected.includes(id));
  return allSelected
    ? selected.filter((id) => !workspace.selectableIds.includes(id))
    : [...new Set([...selected, ...workspace.selectableIds])];
}
