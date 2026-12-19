import type { PluginClientContext } from "@getpaseo/plugin/client";
import { routeRpc } from "../shared/contracts";
import { parseRouteArgs, TO_USAGE } from "../shared/parse";
import { getSelectedTarget } from "./target-selection";

export function registerToCommand(client: PluginClientContext): void {
  client.addSlashCommand({
    name: "to",
    description: "Route a message to another agent, in this or another workspace",
    argumentHint: "<alias> <message>",
    context: "agent",
    async onSubmit({ args, rpc, agent, workspace }) {
      const selected = getSelectedTarget(agent.id);
      const parsed = parseRouteArgs(args);
      if (!parsed.ok && !selected) {
        throw new Error(parsed.error || TO_USAGE);
      }
      if (selected && args.trim().length === 0) {
        throw new Error(TO_USAGE);
      }
      const result = await rpc(routeRpc, {
        currentAgentId: agent.id,
        workspaceId: workspace.id,
        hostId: workspace.hostId,
        args,
        selectedTargetId: selected?.agentId ?? null,
      });
      if (result.error && result.status === "failed") {
        const receiptNote =
          result.receiptAppended === false ? " The timeline receipt was not shown." : "";
        throw new Error(`${result.error}${receiptNote}`);
      }
      if (result.receiptAppended === false) {
        throw new Error("Routed, but the timeline receipt was not shown.");
      }
    },
  });
}
