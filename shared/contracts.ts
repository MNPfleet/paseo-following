import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { RouteResultSchema } from "./receipt";

export const routeRpc = defineRpc({
  name: "to.route",
  input: z.object({
    currentAgentId: z.string(),
    workspaceId: z.string(),
    hostId: z.string().nullable().optional(),
    args: z.string(),
    selectedTargetId: z.string().nullable().optional(),
  }),
  output: RouteResultSchema,
});


export const renderSpeechRpc = defineRpc({
  name: "to.render-speech",
  input: z.object({ text: z.string() }),
  output: z.object({
    base64: z.string(),
    mimeType: z.literal("audio/wav"),
  }),
});

export const listSpeechVoicesRpc = defineRpc({
  name: "to.speech-voices",
  input: z.object({}),
  output: z.object({ voices: z.array(z.string()) }),
});

export const agentReplyRpc = defineRpc({
  name: "to.reply",
  input: z.object({
    fromAgentId: z.string(),
    recipientId: z.string(),
    message: z.string(),
  }),
  output: z.object({
    ok: z.boolean(),
    error: z.string().nullable(),
  }),
});
