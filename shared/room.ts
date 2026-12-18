import { z } from "zod";

export const RoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  workspaceId: z.string(),
  participants: z.array(z.string()),
  defaultRecipientId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Room = z.infer<typeof RoomSchema>;

export const RoomStoreSchema = z.object({
  version: z.literal(1),
  rooms: z.array(RoomSchema),
});
export type RoomStore = z.infer<typeof RoomStoreSchema>;

export const EMPTY_ROOM_STORE: RoomStore = { version: 1, rooms: [] };

function updateRoom(
  store: RoomStore,
  roomId: string,
  update: (room: Room) => Room,
): RoomStore {
  const room = store.rooms.find((candidate) => candidate.id === roomId);
  if (!room) throw new Error(`Room "${roomId}" was not found.`);
  const next = update(room);
  return {
    ...store,
    rooms: store.rooms.map((candidate) => (candidate.id === roomId ? next : candidate)),
  };
}

export function upsertRoom(store: RoomStore, room: Room): RoomStore {
  const exists = store.rooms.some((candidate) => candidate.id === room.id);
  return {
    ...store,
    rooms: exists
      ? store.rooms.map((candidate) => (candidate.id === room.id ? room : candidate))
      : [...store.rooms, room],
  };
}

export function listRooms(store: RoomStore, workspaceId: string): Room[] {
  return store.rooms
    .filter((room) => room.workspaceId === workspaceId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name));
}

export function createRoom(
  store: RoomStore,
  input: {
    id: string;
    name: string;
    workspaceId: string;
    defaultRecipientId?: string | null;
    participants?: readonly string[];
  },
  now: string,
): RoomStore {
  const participants = [...new Set(input.participants ?? [])];
  const defaultRecipientId = input.defaultRecipientId ?? null;
  if (defaultRecipientId && !participants.includes(defaultRecipientId)) {
    participants.push(defaultRecipientId);
  }
  const room: Room = {
    id: input.id,
    name: input.name.trim(),
    workspaceId: input.workspaceId,
    participants,
    defaultRecipientId,
    createdAt: now,
    updatedAt: now,
  };
  return { ...store, rooms: [...store.rooms, room] };
}

export function renameRoom(store: RoomStore, roomId: string, name: string, now: string): RoomStore {
  return updateRoom(store, roomId, (room) => ({ ...room, name: name.trim(), updatedAt: now }));
}

export function deleteRoom(store: RoomStore, roomId: string): RoomStore {
  return { ...store, rooms: store.rooms.filter((room) => room.id !== roomId) };
}

export function addParticipant(
  store: RoomStore,
  roomId: string,
  agentId: string,
  now: string,
): RoomStore {
  return updateRoom(store, roomId, (room) => ({
    ...room,
    participants: room.participants.includes(agentId)
      ? room.participants
      : [...room.participants, agentId],
    updatedAt: now,
  }));
}

export function removeParticipant(
  store: RoomStore,
  roomId: string,
  agentId: string,
  now: string,
): RoomStore {
  return updateRoom(store, roomId, (room) => {
    const participants = room.participants.filter((id) => id !== agentId);
    return {
      ...room,
      participants,
      defaultRecipientId:
        room.defaultRecipientId === agentId
          ? (participants[0] ?? null)
          : room.defaultRecipientId,
      updatedAt: now,
    };
  });
}

export function setDefaultRecipient(
  store: RoomStore,
  roomId: string,
  agentId: string,
  now: string,
): RoomStore {
  return updateRoom(store, roomId, (room) => {
    if (!room.participants.includes(agentId)) {
      throw new Error(`Agent "${agentId}" is not a participant in room "${roomId}".`);
    }
    return { ...room, defaultRecipientId: agentId, updatedAt: now };
  });
}

/** The composer's recipient: an explicit roster choice, else the room master. */
export function roomRecipient(room: Room, selectedAgentId?: string | null): string | null {
  if (selectedAgentId && room.participants.includes(selectedAgentId)) return selectedAgentId;
  if (room.defaultRecipientId && room.participants.includes(room.defaultRecipientId)) {
    return room.defaultRecipientId;
  }
  return room.participants[0] ?? null;
}

export interface RoomTimelineItemLike {
  type?: string;
  text?: string;
  message?: string;
}

export interface RoomTimelineEntryLike {
  timestamp?: string;
  seqStart?: number;
  item?: RoomTimelineItemLike;
}

export interface RoomTranscriptInput {
  agentId: string;
  agentName: string;
  entries: readonly RoomTimelineEntryLike[];
}

export interface RoomMessage {
  id: string;
  agentId: string;
  speaker: string;
  role: "agent" | "captain" | "system";
  text: string;
  timestamp: string;
}

/** Turns one agent's timeline entries into labelled room messages. */
function messagesFrom(input: RoomTranscriptInput): RoomMessage[] {
  const messages: RoomMessage[] = [];
  input.entries.forEach((entry, index) => {
    const item = entry.item;
    if (!item?.type) return;
    let role: RoomMessage["role"];
    let speaker: string;
    if (item.type === "assistant_message") {
      role = "agent";
      speaker = input.agentName;
    } else if (item.type === "user_message") {
      role = "captain";
      speaker = "Captain";
    } else if (item.type === "error" || item.type === "notification") {
      role = "system";
      speaker = input.agentName;
    } else {
      return;
    }
    const text = (item.text ?? item.message ?? "").trim();
    if (!text) return;
    const timestamp = entry.timestamp ?? "";
    messages.push({
      id: `${input.agentId}:${entry.seqStart ?? timestamp}:${index}:${item.type}`,
      agentId: input.agentId,
      speaker,
      role,
      text,
      timestamp,
    });
  });
  return messages;
}

/** Merges participants' timelines by timestamp, with speaker labels. */
export function mergeRoomMessages(inputs: readonly RoomTranscriptInput[]): RoomMessage[] {
  return inputs
    .flatMap(messagesFrom)
    .sort(
      (a, b) =>
        (Date.parse(a.timestamp) || 0) - (Date.parse(b.timestamp) || 0) ||
        a.agentId.localeCompare(b.agentId) ||
        a.id.localeCompare(b.id),
    );
}
