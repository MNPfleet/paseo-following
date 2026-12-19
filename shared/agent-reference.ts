/** The one shape for naming an agent and placing it in a workspace. */
export interface AgentReference {
  id: string;
  name: string;
  workspaceId: string | null;
  workspaceName: string | null;
}

export function agentReference(input: {
  id: string;
  name: string;
  workspaceId?: string | null;
  workspaceName?: string | null;
}): AgentReference {
  return {
    id: input.id,
    name: input.name,
    workspaceId: input.workspaceId ?? null,
    workspaceName: input.workspaceName ?? null,
  };
}
