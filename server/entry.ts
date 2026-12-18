import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PluginTimelineItem } from "@getpaseo/plugin";
import { roomDeleteRpc, roomListRpc, roomSaveRpc, routeRpc } from "../shared/contracts";
import { RECEIPT_KIND, RECEIPT_VERSION, type ReceiptData } from "../shared/receipt";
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

  server.handle(roomListRpc, async ({ workspaceId }) => {
    const store = await readRoomStore(roomPath);
    return { rooms: listRooms(store, workspaceId) };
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

  return () => {};
}
