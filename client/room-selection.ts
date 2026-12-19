let selectedRoomId: string | null = null;
const listeners = new Set<() => void>();

export function getSelectedRoomId(): string | null {
  return selectedRoomId;
}

export function setSelectedRoomId(roomId: string | null): void {
  if (selectedRoomId === roomId) return;
  selectedRoomId = roomId;
  for (const listener of listeners) listener();
}

export function subscribeSelectedRoomId(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
