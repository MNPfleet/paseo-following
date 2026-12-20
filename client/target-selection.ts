import type { AgentReference } from "../shared/agent-reference";

export interface SelectedTarget extends AgentReference {
  status: string;
}

const EMPTY: readonly SelectedTarget[] = [];
const selections = new Map<string, SelectedTarget[]>();
const listeners = new Map<string, Set<() => void>>();

function notify(agentId: string) {
  for (const listener of listeners.get(agentId) ?? []) listener();
}

export function getSelectedTargets(agentId: string): readonly SelectedTarget[] {
  return selections.get(agentId) ?? EMPTY;
}

/** The first selected target, for single-target consumers such as /to. */
export function getSelectedTarget(agentId: string): SelectedTarget | null {
  return getSelectedTargets(agentId)[0] ?? null;
}

export function setSelectedTargets(agentId: string, targets: readonly SelectedTarget[]): void {
  if (targets.length === 0) selections.delete(agentId);
  else selections.set(agentId, [...targets]);
  notify(agentId);
}

export function setSelectedTarget(agentId: string, target: SelectedTarget | null): void {
  setSelectedTargets(agentId, target ? [target] : []);
}

export function toggleSelectedTarget(agentId: string, target: SelectedTarget): void {
  const current = getSelectedTargets(agentId);
  setSelectedTargets(
    agentId,
    current.some((candidate) => candidate.id === target.id)
      ? current.filter((candidate) => candidate.id !== target.id)
      : [...current, target],
  );
}

export function clearSelectedTarget(agentId: string): void {
  setSelectedTargets(agentId, []);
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
