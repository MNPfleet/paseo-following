import { randomUUID } from "node:crypto";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PluginTimelineItem } from "@getpaseo/plugin";
import { roomDeleteRpc, roomListRpc, roomSaveRpc, roomSendRpc, routeRpc } from "../shared/contracts";
import {
  buildMessagePreview,
  MAX_MESSAGE_CHARS,
  RECEIPT_KIND,
  RECEIPT_VERSION,
  type ReceiptData,
} from "../shared/receipt";
import { deleteRoom, listRooms, upsertRoom } from "../shared/room";
import { pickerSettings } from "../shared/settings";
import { toAliasAgents } from "../shared/resolve";
import { handleRoute } from "./route";
import { readRoomStore, resolveRoomStorePath, writeRoomStore } from "./room-store";
import { appendRoutingRecord, resolveRoutingLogPath } from "./store";

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Room operation failed.";
}

export function contribute(server: PluginServerContext) {
  server.registerSettings(pickerSettings);
  const logPath = resolveRoutingLogPath();
  const roomPath = resolveRoomStorePath();
  server.handle(routeRpc, async (input, { paseo }) => {
    return handleRoute(input, {
      listAgents: async () => {
        const [agents, workspaces] = await Promise.all([
          paseo.agents.list({
            filter: {
              includeArchived: true,
              includeBackground: true,
            },
          }),
          paseo.workspaces.list(),
        ]);
        const workspaceNames = new Map(workspaces.entries.map((entry) => [entry.id, entry.name]));
        return toAliasAgents(agents.entries, workspaceNames);
      },
      send: async (agentId, message) => {
        await paseo.agents.ref(agentId).send(message, { activeTurnBehavior: "queue" });
      },
      appendReceipt: async (currentAgentId, receipt) => {
        await paseo.agents.ref(currentAgentId).timeline.append({
          type: "plugin",
          id: receipt.id,
          kind: RECEIPT_KIND,
          version: RECEIPT_VERSION,
          data: receipt.data as unknown as PluginTimelineItem["data"],
        });
      },
      persistRecord: (record) => appendRoutingRecord(logPath, record),
    });
  });

  server.handle(roomListRpc, async () => {
    const store = await readRoomStore(roomPath);
    return { rooms: listRooms(store) };
  });

  server.handle(roomSaveRpc, async ({ room }) => {
    try {
      const store = await readRoomStore(roomPath);
      await writeRoomStore(roomPath, upsertRoom(store, room));
      return { ok: true, error: null };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  });

  server.handle(roomDeleteRpc, async ({ roomId }) => {
    try {
      const store = await readRoomStore(roomPath);
      await writeRoomStore(roomPath, deleteRoom(store, roomId));
      return { ok: true, error: null };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  });

  server.handle(roomSendRpc, async ({ roomId, recipientId, masterId, message }, { paseo }) => {
    const text = message.trim();
    if (!text) return { ok: false, error: "Message is empty." };
    if (message.length > MAX_MESSAGE_CHARS) {
      return {
        ok: false,
        error: `Message is too long: ${message.length} characters; the limit is ${MAX_MESSAGE_CHARS} characters.`,
      };
    }
    const recordId = randomUUID();
    const createdAt = new Date().toISOString();
    const record = {
      id: recordId,
      createdAt,
      currentAgentId: `room:${roomId}`,
      workspaceId: "",
      hostId: null,
      alias: recipientId,
      targetAgentId: recipientId,
      targetName: recipientId,
      targetWorkspaceId: null,
      targetWorkspaceName: null,
      message: text,
      messageLength: text.length,
      deliveryState: "queued" as const,
      error: null,
    };
    try {
      await paseo.agents.ref(recipientId).send(text, { activeTurnBehavior: "queue" });
    } catch (sendError) {
      await appendRoutingRecord(logPath, {
        ...record,
        deliveryState: "failed",
        error: errorMessage(sendError),
      }).catch(() => {});
      return { ok: false, error: `Delivery failed: ${errorMessage(sendError)}` };
    }
    try {
      await appendRoutingRecord(logPath, record);
    } catch (persistError) {
      return {
        ok: false,
        error: `Message was delivered, but the routing record could not be saved: ${errorMessage(persistError)}`,
      };
    }
    if (masterId) {
      const receipt: ReceiptData = {
        recordId,
        alias: recipientId,
        state: "queued",
        targetAgentId: recipientId,
        targetName: recipientId,
        targetWorkspaceName: null,
        hostId: null,
        messagePreview: buildMessagePreview(text),
        messageLength: text.length,
        bodyStored: true,
        error: null,
        createdAt,
      };
      await paseo.agents
        .ref(masterId)
        .timeline.append({
          type: "plugin",
          id: `to-router-room-${recordId}`,
          kind: RECEIPT_KIND,
          version: RECEIPT_VERSION,
          data: receipt as unknown as PluginTimelineItem["data"],
        })
        .catch(() => {});
    }
    return { ok: true, error: null };
  });

  return () => {};
}
