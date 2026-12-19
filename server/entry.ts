import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PluginTimelineItem } from "@getpaseo/plugin";
import { routeRpc } from "../shared/contracts";
import { RECEIPT_KIND, RECEIPT_VERSION, type ReceiptData } from "../shared/receipt";
import { pickerSettings } from "../shared/settings";
import { toAliasAgents } from "../shared/resolve";
import { handleRoute } from "./route";
import { appendRoutingRecord, resolveRoutingLogPath } from "./store";

export function contribute(server: PluginServerContext) {
  server.registerSettings(pickerSettings);
  const logPath = resolveRoutingLogPath();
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

  return () => {};
}
