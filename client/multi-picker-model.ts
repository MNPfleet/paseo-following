export function toggleSelection(selected: readonly string[], agentId: string): string[] {
  return selected.includes(agentId)
    ? selected.filter((id) => id !== agentId)
    : [...selected, agentId];
}

export interface BroadcastResultRow {
  agentId: string;
  label: "Queued" | "Failed";
  error: string | null;
}

export function broadcastResults(
  selected: readonly string[],
  results: Readonly<Record<string, { ok: boolean; error: string | null }>>,
): BroadcastResultRow[] {
  return selected.map((agentId) => {
    const result = results[agentId];
    return result?.ok
      ? { agentId, label: "Queued", error: null }
      : { agentId, label: "Failed", error: result?.error ?? "No result." };
  });
}
