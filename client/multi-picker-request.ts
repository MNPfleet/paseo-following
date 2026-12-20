let pendingAgentId: string | null = null;
const listeners = new Set<() => void>();

/** Ask the chat footer to open its full multi-select sheet for this agent. */
export function requestMultiPicker(agentId: string): void {
  pendingAgentId = agentId;
  for (const listener of listeners) listener();
}

export function takeMultiPickerRequest(): string | null {
  const value = pendingAgentId;
  pendingAgentId = null;
  return value;
}

export function subscribeMultiPickerRequest(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
