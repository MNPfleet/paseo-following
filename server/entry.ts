import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PluginTimelineItem } from "@getpaseo/plugin";
import { routeRpc } from "../shared/contracts";
import { RECEIPT_KIND, RECEIPT_VERSION, type ReceiptData } from "../shared/receipt";
import { handleRoute, toAliasAgents } from "./route";
import { appendRoutingRecord, resolveRoutingLogPath } from "./store";

export function contribute(server: PluginServerContext) {
  const logPath = resolveRoutingLogPath();
  server.handle(routeRpc, async (input, { paseo }) => {
    return handleRoute(input, {
      listAgents: async (workspaceId) => {
        const result = await paseo.agents.list({
          filter: {
            workspaceId,
            includeArchived: true,
            includeBackground: true,
          },
        });
        return toAliasAgents(result.entries);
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
  return () => {};
}
