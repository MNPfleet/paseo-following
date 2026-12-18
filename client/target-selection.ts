export interface SelectedTarget {
  agentId: string;
  name: string;
  status: string;
  workspaceId: string | null;
  workspaceName: string | null;
}

const selections = new Map<string, SelectedTarget>();
const listeners = new Map<string, Set<() => void>>();

/** The target chosen in the composer picker for one agent's composer, if any. */
export function getSelectedTarget(agentId: string): SelectedTarget | null {
  return selections.get(agentId) ?? null;
}

export function setSelectedTarget(agentId: string, target: SelectedTarget | null): void {
  if (target) {
    selections.set(agentId, target);
  } else {
    selections.delete(agentId);
  }
  for (const listener of listeners.get(agentId) ?? []) listener();
}

export function clearSelectedTarget(agentId: string): void {
  setSelectedTarget(agentId, null);
}

export function subscribeSelectedTarget(agentId: string, listener: () => void): () => void {
  let set = listeners.get(agentId);
  if (!set) {
    set = new Set();
    listeners.set(agentId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set?.size === 0) listeners.delete(agentId);
  };
}
