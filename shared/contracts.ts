import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { RouteResultSchema } from "./receipt";
import { RoomSchema } from "./room";

export const routeRpc = defineRpc({
  name: "to.route",
  input: z.object({
    currentAgentId: z.string(),
    workspaceId: z.string(),
    hostId: z.string(),
    args: z.string(),
    selectedTargetId: z.string().nullable().optional(),
    forceSelectedTarget: z.boolean().optional(),
  }),
  output: RouteResultSchema,
});

const RoomMutationResultSchema = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
});

export const roomListRpc = defineRpc({
  name: "room.list",
  input: z.object({}),
  output: z.object({ rooms: z.array(RoomSchema) }),
});

export const roomSaveRpc = defineRpc({
  name: "room.save",
  input: z.object({ room: RoomSchema }),
  output: RoomMutationResultSchema,
});

export const roomDeleteRpc = defineRpc({
  name: "room.delete",
  input: z.object({ roomId: z.string() }),
  output: RoomMutationResultSchema,
});

export const roomSendRpc = defineRpc({
  name: "room.send",
  input: z.object({
    roomId: z.string(),
    recipientId: z.string(),
    masterId: z.string().nullable().optional(),
    message: z.string(),
  }),
  output: RoomMutationResultSchema,
});
