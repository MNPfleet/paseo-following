const counts = new Map<string, number>();
const listeners = new Map<string, Set<() => void>>();

/** How many other agent chips the Following row shows for one agent's chat. */
export function getFollowingChipCount(agentId: string): number {
  return counts.get(agentId) ?? 0;
}

export function setFollowingChipCount(agentId: string, count: number): void {
  if ((counts.get(agentId) ?? 0) === count) return;
  if (count === 0) counts.delete(agentId);
  else counts.set(agentId, count);
  for (const listener of listeners.get(agentId) ?? []) listener();
}

export function subscribeFollowingChipCount(agentId: string, listener: () => void): () => void {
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
