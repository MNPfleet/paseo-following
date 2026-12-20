import { randomUUID } from "node:crypto";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PluginTimelineItem } from "@getpaseo/plugin";
import {
  agentReplyRpc,
  listSpeechVoicesRpc,
  renderSpeechRpc,
  routeRpc,
} from "../shared/contracts";
import {
  MAX_MESSAGE_CHARS,
  RECEIPT_KIND,
  RECEIPT_VERSION,
  type ReceiptData,
} from "../shared/receipt";
import { pickerSettings } from "../shared/settings";
import { prepareSpeechText, resolveSpeechVoice } from "../shared/speech";
import { toAliasAgents } from "../shared/resolve";
import { handleRoute } from "./route";
import { listPiperVoices, renderSpeechWav } from "./speech";
import { appendRoutingRecord, resolveRoutingLogPath } from "./store";

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Reply failed.";
}

export function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(pickerSettings);
  const logPath = resolveRoutingLogPath();
  server.handle(routeRpc, async (input, { paseo }) => {
    return handleRoute(input, {
      listAgents: async () => {
        const state = await settings.read();
        const includeBackground =
          state.status === "ready" ? (state.values.includeBackgroundAgents ?? true) : true;
        const [agents, workspaces] = await Promise.all([
          paseo.agents.list({
            filter: {
              includeArchived: true,
              includeBackground,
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

  server.handle(agentReplyRpc, async ({ fromAgentId, recipientId, message }, { paseo }) => {
    const text = message.trim();
    if (!text) return { ok: false, error: "Type a reply first." };
    if (message.length > MAX_MESSAGE_CHARS) {
      return {
        ok: false,
        error: `Reply is too long: ${message.length} characters; the limit is ${MAX_MESSAGE_CHARS} characters.`,
      };
    }
    const recordId = randomUUID();
    const createdAt = new Date().toISOString();
    const record = {
      id: recordId,
      createdAt,
      currentAgentId: fromAgentId,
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
      return { ok: false, error: `Reply failed: ${errorMessage(sendError)}` };
    }
    try {
      await appendRoutingRecord(logPath, record);
    } catch (persistError) {
      return {
        ok: false,
        error: `Reply was delivered, but the routing record could not be saved: ${errorMessage(persistError)}`,
      };
    }
    return { ok: true, error: null };
  });

  server.handle(listSpeechVoicesRpc, async () => ({
    voices: (await listPiperVoices()).map((voice) => voice.id),
  }));

  server.handle(renderSpeechRpc, async ({ text }) => {
    const prepared = prepareSpeechText(text);
    if (!prepared) throw new Error("There is nothing to read aloud.");
    const voices = await listPiperVoices();
    const state = await settings.read();
    const preferred = state.status === "ready" ? state.values.speechVoice : null;
    const lengthScale = state.status === "ready" ? state.values.speechLengthScale : 1;
    const voice = resolveSpeechVoice(voices, preferred);
    if (!voice) throw new Error("No piper voice is installed.");
    const wav = await renderSpeechWav(prepared, voice.path, { lengthScale });
    return { base64: wav.toString("base64"), mimeType: "audio/wav" as const };
  });

  return () => {};
}
