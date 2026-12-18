import {
  agentDisplayName,
  agentWorkspaceLabel,
  rankAgentsForPicker,
  type AliasAgent,
} from "../shared/resolve";

export interface TargetOption {
  id: string;
  label: string;
  description: string;
  agentId: string;
  status: string;
  workspaceId: string | null;
  workspaceName: string | null;
  inCurrentWorkspace: boolean;
}

/**
 * Searchable picker rows: the current workspace's agents first, then other
 * workspaces, each row naming its status and workspace.
 */
export function buildTargetOptions(
  agents: readonly AliasAgent[],
  query: string,
  currentWorkspaceId: string,
  currentAgentId: string,
): TargetOption[] {
  const usable = agents.filter(
    (agent) => agent.id !== currentAgentId && !agent.archivedAt,
  );
  return rankAgentsForPicker(usable, query, currentWorkspaceId).map((agent) => {
    const inCurrentWorkspace = agent.workspaceId === currentWorkspaceId;
    const workspaceName = agentWorkspaceLabel(agent);
    return {
      id: agent.id,
      label: agentDisplayName(agent),
      description: `${agent.status} · ${workspaceName ?? "unknown workspace"}${inCurrentWorkspace ? " · this workspace" : ""}`,
      agentId: agent.id,
      status: agent.status,
      workspaceId: agent.workspaceId ?? null,
      workspaceName: agent.workspaceName ?? null,
      inCurrentWorkspace,
    };
  });
}
