import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { RouteResultSchema } from "./receipt";

export const routeRpc = defineRpc({
  name: "to.route",
  input: z.object({
    currentAgentId: z.string(),
    workspaceId: z.string(),
    hostId: z.string(),
    args: z.string(),
    selectedTargetId: z.string().nullable().optional(),
  }),
  output: RouteResultSchema,
});

