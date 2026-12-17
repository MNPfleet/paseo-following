import { randomUUID } from "node:crypto";
import { parseRouteArgs } from "../shared/parse";
import { buildMessagePreview, type ReceiptData, type RouteResult } from "../shared/receipt";
import {
  agentDisplayName,
  describeResolutionError,
  resolveAlias,
  type AliasAgent,
} from "../shared/resolve";
import { capStoredBody, type RoutingRecord } from "./store";

export interface RouteDeps {
  listAgents(workspaceId: string): Promise<AliasAgent[]>;
  send(agentId: string, message: string): Promise<void>;
  appendReceipt(
    currentAgentId: string,
    receipt: { id: string; data: ReceiptData },
  ): Promise<void>;
  persistRecord(record: RoutingRecord): Promise<void>;
  now?(): string;
  randomId?(): string;
}

export interface RouteInput {
  currentAgentId: string;
  workspaceId: string;
  hostId: string;
  args: string;
}

export function toAliasAgents(
  entries: ReadonlyArray<{
    agent: {
      id: string;
      title: string | null;
      labels?: Readonly<Record<string, string>>;
      status: string;
      archivedAt?: string | null;
      providerUnavailable?: boolean;
    };
  }>,
): AliasAgent[] {
  return entries.map(({ agent }) => ({
    id: agent.id,
    title: agent.title,
    labels: agent.labels ?? {},
    status: agent.status,
    archivedAt: agent.archivedAt ?? null,
    providerUnavailable: agent.providerUnavailable === true,
  }));
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === "string" ? error : "Routing failed.";
}

function receiptIdFor(recordId: string): string {
  return `to-router-${recordId}`;
}

export async function handleRoute(input: RouteInput, deps: RouteDeps): Promise<RouteResult> {
  const parsed = parseRouteArgs(input.args);
  if (!parsed.ok) {
    return {
      status: "failed",
      state: "failed",
      recordId: null,
      targetAgentId: null,
      targetName: null,
      error: parsed.error,
      usage: true,
    };
  }

  const now = deps.now ?? (() => new Date().toISOString());
  const randomId = deps.randomId ?? randomUUID;
  const recordId = randomId();
  const createdAt = now();
  const { alias, message } = parsed;
  const capped = capStoredBody(message);

  async function finish(options: {
    state: "queued" | "failed";
    targetAgentId: string | null;
    targetName: string | null;
    error: string | null;
  }): Promise<RouteResult> {
    const record: RoutingRecord = {
      id: recordId,
      createdAt,
      currentAgentId: input.currentAgentId,
      workspaceId: input.workspaceId,
      hostId: input.hostId || null,
      alias,
      targetAgentId: options.targetAgentId,
      targetName: options.targetName,
      message: capped.message,
      messageLength: message.length,
      bodyTruncated: capped.bodyTruncated,
      deliveryState: options.state,
      error: options.error,
    };

    let error = options.error;
    try {
      await deps.persistRecord(record);
    } catch (persistError) {
      const persistMessage = `Routing record could not be saved: ${errorMessage(persistError)}`;
      error = error ? `${error} ${persistMessage}` : persistMessage;
    }

    const data: ReceiptData = {
      recordId,
      alias,
      state: options.state,
      targetAgentId: options.targetAgentId,
      targetName: options.targetName,
      hostId: input.hostId || null,
      messagePreview: buildMessagePreview(message),
      messageLength: message.length,
      bodyStored: true,
      error,
      createdAt,
    };
    try {
      await deps.appendReceipt(input.currentAgentId, {
        id: receiptIdFor(recordId),
        data,
      });
    } catch (receiptError) {
      console.error("[to-router] failed to append receipt", receiptError);
    }

    return {
      status: options.state === "failed" ? "failed" : "routed",
      state: options.state,
      recordId,
      targetAgentId: options.targetAgentId,
      targetName: options.targetName,
      error,
    };
  }

  let agents: AliasAgent[];
  try {
    agents = await deps.listAgents(input.workspaceId);
  } catch (listError) {
    return finish({
      state: "failed",
      targetAgentId: null,
      targetName: null,
      error: `Could not list agents: ${errorMessage(listError)}`,
    });
  }

  const resolution = resolveAlias(agents, alias);
  if (resolution.kind !== "matched") {
    return finish({
      state: "failed",
      targetAgentId: null,
      targetName: null,
      error: describeResolutionError(resolution),
    });
  }

  const targetName = resolution.name || agentDisplayName(resolution.agent);
  try {
    await deps.send(resolution.agent.id, message);
  } catch (sendError) {
    return finish({
      state: "failed",
      targetAgentId: resolution.agent.id,
      targetName,
      error: `Delivery to ${targetName} failed: ${errorMessage(sendError)}`,
    });
  }

  return finish({
    state: "queued",
    targetAgentId: resolution.agent.id,
    targetName,
    error: null,
  });
}
