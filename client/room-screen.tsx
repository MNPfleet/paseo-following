import type { PluginScreenProps, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { usePaseo, useRpc } from "@getpaseo/plugin/client";
import { ScrollView, SidebarRow, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  roomDeleteRpc,
  roomListRpc,
  roomSaveRpc,
  roomSendRpc,
} from "../shared/contracts";
import {
  addParticipant,
  createRoom,
  deleteRoom,
  listRooms,
  mergeRoomMessages,
  removeParticipant,
  renameRoom,
  roomRecipient,
  setDefaultRecipient,
  type Room,
  type RoomMessage,
  type RoomStore,
  type RoomTimelineEntryLike,
} from "../shared/room";
import { toAliasAgents, type AliasAgent } from "../shared/resolve";
import { buildParticipantOptions } from "./picker-model";
import { setSelectedRoomId as setCurrentRoomId } from "./room-selection";
import { ROOM_SCREEN_ID } from "./room-contribution";

function nowIso(): string {
  return new Date().toISOString();
}

function newRoomId(): string {
  return `room-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Room operation failed.";
}

export function RoomsSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="Users"
      label="Rooms"
      active={currentScreen?.screenId === ROOM_SCREEN_ID}
      onPress={() => openScreen({ screenId: ROOM_SCREEN_ID })}
    />
  );
}

export function RoomsScreen({ theme, layout }: PluginScreenProps) {
  const paseo = usePaseo();
  const listRoomsRpc = useRpc(roomListRpc);
  const saveRoomRpc = useRpc(roomSaveRpc);
  const deleteRoomRpc = useRpc(roomDeleteRpc);
  const sendRoomRpc = useRpc(roomSendRpc);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [agents, setAgents] = useState<AliasAgent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [participantQuery, setParticipantQuery] = useState("");
  const [selectedRecipientId, setSelectedRecipientId] = useState<string | null>(null);
  const [composerText, setComposerText] = useState("");
  const [transcript, setTranscript] = useState<RoomMessage[]>([]);
  const [transcriptNote, setTranscriptNote] = useState<string | null>(null);
  const [sentMessages, setSentMessages] = useState<RoomMessage[]>([]);

  const room = rooms.find((candidate) => candidate.id === selectedRoomId) ?? null;
  const agentById = useMemo(() => new Map(agents.map((agent) => [agent.id, agent])), [agents]);
  const nameFor = useCallback(
    (id: string) => agentById.get(id)?.title?.trim() || id,
    [agentById],
  );
  const store: RoomStore = useMemo(() => ({ version: 1, rooms }), [rooms]);
  const participantOptions = useMemo(
    () => buildParticipantOptions(agents, participantQuery, room?.participants ?? []),
    [agents, participantQuery, room?.participants],
  );

  const loadAgents = useCallback(async () => {
    const [agentList, workspaceList] = await Promise.all([
      paseo.agents.list({ filter: { includeArchived: false, includeBackground: true } }),
      paseo.workspaces.list(),
    ]);
    const names = new Map(workspaceList.entries.map((entry) => [entry.id, entry.name]));
    setAgents(toAliasAgents(agentList.entries, names));
  }, [paseo]);

  const loadRooms = useCallback(async () => {
    const result = await listRoomsRpc({});
    setRooms(result.rooms);
  }, [listRoomsRpc]);

  useEffect(() => {
    void loadAgents().catch((loadError) => setError(errorMessage(loadError)));
    void loadRooms().catch((loadError) => setError(errorMessage(loadError)));
  }, [loadAgents, loadRooms]);

  useEffect(() => {
    if (!selectedRoomId && rooms.length > 0) setSelectedRoomId(rooms[0].id);
  }, [rooms, selectedRoomId]);

  useEffect(() => {
    setCurrentRoomId(room?.id ?? null);
  }, [room?.id]);

  useEffect(() => {
    if (!room) return;
    setDraftName(room.name);
    setSelectedRecipientId(room.defaultRecipientId);
    setSentMessages([]);
  }, [room?.id, room?.defaultRecipientId]);

  const persistStore = useCallback(
    async (next: RoomStore, changedRoomId?: string) => {
      setRooms(next.rooms);
      if (!changedRoomId) return;
      const changed = next.rooms.find((candidate) => candidate.id === changedRoomId);
      if (!changed) return;
      const result = await saveRoomRpc({ room: changed });
      if (!result.ok) setError(result.error ?? "Could not save the room.");
    },
    [saveRoomRpc],
  );

  const createNewRoom = useCallback(async () => {
    const id = newRoomId();
    const next = createRoom(store, { id, name: "New room" }, nowIso());
    setSelectedRoomId(id);
    await persistStore(next, id);
  }, [store, persistStore]);

  const rename = useCallback(async () => {
    if (!room || !draftName.trim()) return;
    await persistStore(renameRoom(store, room.id, draftName, nowIso()), room.id);
  }, [room, draftName, store, persistStore]);

  const removeRoom = useCallback(async () => {
    if (!room) return;
    const result = await deleteRoomRpc({ roomId: room.id });
    if (!result.ok) {
      setError(result.error ?? "Could not delete the room.");
      return;
    }
    const next = deleteRoom(store, room.id);
    setRooms(next.rooms);
    setSelectedRoomId(next.rooms[0]?.id ?? null);
  }, [room, deleteRoomRpc, store]);

  const addRoomParticipant = useCallback(
    async (participantId: string) => {
      if (!room) return;
      let next = addParticipant(store, room.id, participantId, nowIso());
      if (!room.defaultRecipientId) {
        next = setDefaultRecipient(next, room.id, participantId, nowIso());
      }
      setParticipantQuery("");
      await persistStore(next, room.id);
    },
    [room, store, persistStore],
  );

  const removeRoomParticipant = useCallback(
    async (participantId: string) => {
      if (!room) return;
      await persistStore(removeParticipant(store, room.id, participantId, nowIso()), room.id);
    },
    [room, store, persistStore],
  );

  const makeMaster = useCallback(async () => {
    if (!room || !selectedRecipientId) return;
    await persistStore(setDefaultRecipient(store, room.id, selectedRecipientId, nowIso()), room.id);
  }, [room, selectedRecipientId, store, persistStore]);

  const participantKey = room?.participants.join(",") ?? "";
  const agentKey = agents.map((agent) => agent.id).join(",");
  useEffect(() => {
    if (!room) {
      setTranscript([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const inputs: Array<{ agentId: string; agentName: string; entries: RoomTimelineEntryLike[] }> = [];
      const failures: string[] = [];
      for (const participantId of room.participants) {
        const name = agentById.get(participantId)?.title?.trim() || participantId;
        try {
          const payload = await paseo.agents.ref(participantId).timeline.refetch({
            direction: "tail",
            limit: 100,
          });
          inputs.push({
            agentId: participantId,
            agentName: name,
            entries: payload.entries as unknown as RoomTimelineEntryLike[],
          });
        } catch (readError) {
          failures.push(`${name}: ${errorMessage(readError)}`);
        }
      }
      if (cancelled) return;
      setTranscript(mergeRoomMessages(inputs));
      setTranscriptNote(
        failures.length > 0
          ? inputs.length === 0
            ? `Could not read ${failures.join("; ")}. Showing this room's routed messages instead.`
            : `Could not read ${failures.join("; ")}. Some participants are missing from the transcript.`
          : null,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [room?.id, participantKey, agentKey, paseo, agentById]);

  const send = useCallback(async () => {
    if (!room || !composerText.trim()) return;
    const recipientId = roomRecipient(room, selectedRecipientId);
    if (!recipientId) {
      setError("Add a participant before sending.");
      return;
    }
    const text = composerText.trim();
    const result = await sendRoomRpc({
      roomId: room.id,
      recipientId,
      masterId: room.defaultRecipientId,
      message: text,
    });
    if (!result.ok) {
      setError(result.error ?? "Could not send the message.");
      return;
    }
    setError(null);
    setComposerText("");
    setSentMessages((current) => [
      ...current,
      {
        id: `sent:${Date.now()}:${Math.random()}`,
        agentId: recipientId,
        speaker: `You → ${nameFor(recipientId)}`,
        role: "captain",
        text,
        timestamp: new Date().toISOString(),
      },
    ]);
  }, [room, composerText, selectedRecipientId, sendRoomRpc, nameFor]);

  const transcriptToShow = transcript.length > 0 ? transcript : sentMessages;
  const muted = { color: theme.colors.foregroundMuted };

  return (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        gap: 8,
        padding: layout.compact ? 12 : 20,
        backgroundColor: theme.colors.surface0,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ color: theme.colors.foreground, fontWeight: "700", flex: 1 }}>
          Rooms
        </Text>
        <Pressable onPress={() => void createNewRoom()}>
          <Text style={{ color: theme.colors.accent, fontWeight: "600" }}>New room</Text>
        </Pressable>
      </View>

      {rooms.length > 0 ? (
        <ScrollView horizontal style={{ flexGrow: 0 }}>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {rooms.map((candidate) => (
              <Pressable
                key={candidate.id}
                onPress={() => setSelectedRoomId(candidate.id)}
                style={{
                  paddingVertical: 5,
                  paddingHorizontal: 10,
                  borderRadius: 999,
                  backgroundColor:
                    candidate.id === room?.id ? theme.colors.accent : theme.colors.surface1,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                }}
              >
                <Text
                  style={{
                    color:
                      candidate.id === room?.id
                        ? theme.colors.accentForeground
                        : theme.colors.foreground,
                    fontSize: 12,
                  }}
                >
                  {candidate.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      ) : null}

      {error ? <Text style={{ color: theme.colors.statusDanger }}>{error}</Text> : null}

      {!room ? (
        <Text style={muted}>No rooms yet. Create one to gather agents and messages.</Text>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              onSubmitEditing={() => void rename()}
              style={{
                flex: 1,
                color: theme.colors.foreground,
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                paddingHorizontal: 8,
                paddingVertical: 6,
              }}
            />
            <Pressable onPress={() => void rename()}>
              <Text style={{ color: theme.colors.accent }}>Rename</Text>
            </Pressable>
            <Pressable onPress={() => void removeRoom()}>
              <Text style={{ color: theme.colors.statusDanger }}>Delete</Text>
            </Pressable>
          </View>

          <ScrollView horizontal style={{ flexGrow: 0 }}>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {room.participants.map((participantId) => {
                const participant = agentById.get(participantId);
                const isMaster = participantId === room.defaultRecipientId;
                const isTarget = participantId === (selectedRecipientId ?? roomRecipient(room));
                return (
                  <View
                    key={participantId}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingVertical: 5,
                      paddingHorizontal: 8,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: isTarget ? theme.colors.accent : theme.colors.border,
                      backgroundColor: theme.colors.surface1,
                    }}
                  >
                    <Pressable onPress={() => setSelectedRecipientId(participantId)}>
                      <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>
                        {isMaster ? "★ " : ""}
                        {participant?.title?.trim() || participantId}
                        {isTarget ? " · target" : ""}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => void removeRoomParticipant(participantId)}>
                      <Text style={muted}>×</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          {selectedRecipientId && selectedRecipientId !== room.defaultRecipientId ? (
            <Pressable onPress={() => void makeMaster()}>
              <Text style={{ color: theme.colors.accent, fontSize: 12 }}>
                Make {nameFor(selectedRecipientId)} the room master
              </Text>
            </Pressable>
          ) : null}

          <TextInput
            value={participantQuery}
            onChangeText={setParticipantQuery}
            placeholder="Search agents to add"
            placeholderTextColor={theme.colors.foregroundMuted}
            style={{
              color: theme.colors.foreground,
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
            }}
          />
          {participantQuery.trim().length > 0 ? (
            <ScrollView style={{ maxHeight: 140 }}>
              {participantOptions.map((group) => (
                <Pressable
                  key={group.key}
                  onPress={() => void addRoomParticipant(group.primary.agentId)}
                  style={{ paddingVertical: 5, paddingHorizontal: 6 }}
                >
                  <Text style={{ color: theme.colors.foreground }}>
                    {group.name}
                    {group.count > 1 ? ` ×${group.count}` : ""} · {group.primary.status} ·{" "}
                    {group.primary.workspaceName ?? "unknown workspace"}
                  </Text>
                </Pressable>
              ))}
              {participantOptions.length === 0 ? (
                <Text style={muted}>No matching agents.</Text>
              ) : null}
            </ScrollView>
          ) : null}

          <Text style={[muted, { fontSize: 12 }]}>
            {transcriptNote ??
              `Merged transcript · ${transcriptToShow.length} message${transcriptToShow.length === 1 ? "" : "s"}`}
          </Text>
          <ScrollView style={{ flex: 1, minHeight: 0, gap: 4 }}>
            {transcriptToShow.map((message) => (
              <View key={message.id} style={{ paddingVertical: 3 }}>
                <Text
                  style={{
                    color:
                      message.role === "captain"
                        ? theme.colors.accent
                        : message.role === "system"
                          ? theme.colors.statusWarning
                          : theme.colors.foreground,
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  {message.speaker}
                </Text>
                <Text style={{ color: theme.colors.foreground }}>{message.text}</Text>
              </View>
            ))}
            {transcriptToShow.length === 0 ? (
              <Text style={muted}>No messages yet.</Text>
            ) : null}
          </ScrollView>

          <View style={{ gap: 6 }}>
            <TextInput
              value={composerText}
              onChangeText={setComposerText}
              onSubmitEditing={() => void send()}
              placeholder={`Message ${nameFor(selectedRecipientId ?? roomRecipient(room) ?? "")}`}
              placeholderTextColor={theme.colors.foregroundMuted}
              multiline
              style={{
                color: theme.colors.foreground,
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 8,
                maxHeight: 120,
              }}
            />
            <Pressable
              onPress={() => void send()}
              style={{
                alignSelf: "flex-end",
                paddingVertical: 7,
                paddingHorizontal: 14,
                borderRadius: 8,
                backgroundColor: theme.colors.accent,
              }}
            >
              <Text style={{ color: theme.colors.accentForeground, fontWeight: "600" }}>
                Send to {nameFor(selectedRecipientId ?? roomRecipient(room) ?? "")}
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
