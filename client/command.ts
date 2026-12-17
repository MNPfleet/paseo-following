import type { PluginClientContext } from "@getpaseo/plugin/client";
import { routeRpc } from "../shared/contracts";
import { parseRouteArgs, TO_USAGE } from "../shared/parse";

export function registerToCommand(client: PluginClientContext): void {
  client.addSlashCommand({
    name: "to",
    description: "Route a message to another agent in this workspace",
    argumentHint: "<alias> <message>",
    context: "agent",
    async onSubmit({ args, rpc, agent, workspace }) {
      const parsed = parseRouteArgs(args);
      if (!parsed.ok) {
        throw new Error(parsed.error || TO_USAGE);
      }
      const result = await rpc(routeRpc, {
        currentAgentId: agent.id,
        workspaceId: workspace.id,
        hostId: workspace.hostId,
        args,
      });
      if (result.usage && result.error) {
        throw new Error(result.error);
      }
    },
  });
}
