import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addParticipant,
  createRoom,
  deleteRoom,
  EMPTY_ROOM_STORE,
  listRooms,
  mergeRoomMessages,
  removeParticipant,
  renameRoom,
  roomRecipient,
  setDefaultRecipient,
} from "./room";

const now = "2026-01-01T00:00:00.000Z";
const later = "2026-01-01T01:00:00.000Z";

function storeWithRoom() {
  return createRoom(
    EMPTY_ROOM_STORE,
    {
      id: "r1",
      name: "Bridge",
      workspaceId: "w1",
      participants: ["a1"],
      defaultRecipientId: "a1",
    },
    now,
  );
}

test("room store creates, lists by workspace, renames, and deletes", () => {
  let store = storeWithRoom();
  store = createRoom(
    store,
    { id: "r2", name: "Elsewhere", workspaceId: "w2", participants: ["b1"] },
    later,
  );
  assert.deepEqual(listRooms(store, "w1").map((room) => room.id), ["r1"]);
  assert.deepEqual(listRooms(store, "w2").map((room) => room.id), ["r2"]);

  store = renameRoom(store, "r1", "  Flight deck  ", later);
  assert.equal(listRooms(store, "w1")[0].name, "Flight deck");
  assert.equal(listRooms(store, "w1")[0].updatedAt, later);

  store = deleteRoom(store, "r1");
  assert.deepEqual(listRooms(store, "w1"), []);
});

test("participants and the default recipient stay consistent", () => {
  let store = storeWithRoom();
  store = addParticipant(store, "r1", "a2", later);
  store = addParticipant(store, "r1", "a2", later);
  assert.deepEqual(listRooms(store, "w1")[0].participants, ["a1", "a2"]);

  store = setDefaultRecipient(store, "r1", "a2", later);
  assert.equal(listRooms(store, "w1")[0].defaultRecipientId, "a2");
  assert.throws(() => setDefaultRecipient(store, "r1", "ghost", later), /not a participant/);

  store = removeParticipant(store, "r1", "a2", later);
  assert.deepEqual(listRooms(store, "w1")[0].participants, ["a1"]);
  assert.equal(listRooms(store, "w1")[0].defaultRecipientId, "a1");
});

test("the composer recipient is the roster selection, else the room master", () => {
  let store = storeWithRoom();
  store = addParticipant(store, "r1", "a2", later);
  const room = listRooms(store, "w1")[0];
  assert.equal(roomRecipient(room), "a1");
  assert.equal(roomRecipient(room, "a2"), "a2");
  assert.equal(roomRecipient(room, "ghost"), "a1");
  assert.equal(roomRecipient({ ...room, defaultRecipientId: null }, "ghost"), "a1");
});

test("merged transcript orders by timestamp and labels each speaker", () => {
  const messages = mergeRoomMessages([
    {
      agentId: "a1",
      agentName: "Ellis",
      entries: [
        {
          timestamp: "2026-01-01T00:02:00.000Z",
          seqStart: 3,
          item: { type: "assistant_message", text: "second" },
        },
        {
          timestamp: "2026-01-01T00:00:30.000Z",
          seqStart: 1,
          item: { type: "user_message", text: "question" },
        },
      ],
    },
    {
      agentId: "a2",
      agentName: "Builder",
      entries: [
        {
          timestamp: "2026-01-01T00:01:00.000Z",
          seqStart: 2,
          item: { type: "assistant_message", text: "first reply" },
        },
        {
          timestamp: "2026-01-01T00:03:00.000Z",
          seqStart: 4,
          item: { type: "tool_call" },
        },
        {
          timestamp: "2026-01-01T00:04:00.000Z",
          seqStart: 5,
          item: { type: "error", message: "boom" },
        },
      ],
    },
  ]);
  assert.deepEqual(messages.map((message) => message.text), [
    "question",
    "first reply",
    "second",
    "boom",
  ]);
  assert.deepEqual(messages.map((message) => message.speaker), [
    "Captain",
    "Builder",
    "Ellis",
    "Builder",
  ]);
  assert.deepEqual(messages.map((message) => message.role), [
    "captain",
    "agent",
    "agent",
    "system",
  ]);
});
