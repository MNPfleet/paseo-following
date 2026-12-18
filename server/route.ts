import { randomUUID } from "node:crypto";
import { parseRouteArgs } from "../shared/parse";
import {
  buildMessagePreview,
  MAX_MESSAGE_CHARS,
  type DeliveryState,
  type ReceiptData,
  type ReceiptState,
  type RouteResult,
} from "../shared/receipt";
import {
  agentDisplayName,
  describeResolutionError,
  resolveAlias,
  type AliasAgent,
} from "../shared/resolve";
import type { RoutingRecord } from "./store";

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
      receiptAppended: null,
    };
  }

  const { alias, message } = parsed;
  if (message.length > MAX_MESSAGE_CHARS) {
    return {
      status: "failed",
      state: "failed",
      recordId: null,
      targetAgentId: null,
      targetName: null,
      error: `Message is too long: ${message.length} characters; the limit is ${MAX_MESSAGE_CHARS} characters.`,
      receiptAppended: null,
    };
  }

  const now = deps.now ?? (() => new Date().toISOString());
  const randomId = deps.randomId ?? randomUUID;
  const recordId = randomId();
  const createdAt = now();
  const hostId = input.hostId || null;

  function recordFor(
    state: DeliveryState,
    targetAgentId: string | null,
    targetName: string | null,
    error: string | null,
  ): RoutingRecord {
    return {
      id: recordId,
      createdAt,
      currentAgentId: input.currentAgentId,
      workspaceId: input.workspaceId,
      hostId,
      alias,
      targetAgentId,
      targetName,
      message,
      messageLength: message.length,
      deliveryState: state,
      error,
    };
  }

  async function persist(record: RoutingRecord, label: string): Promise<string | null> {
    try {
      await deps.persistRecord(record);
      return null;
    } catch (persistError) {
      return `Routing ${label} could not be saved: ${errorMessage(persistError)}`;
    }
  }

  async function finish(options: {
    state: ReceiptState;
    targetAgentId: string | null;
    targetName: string | null;
    error: string | null;
    /** Whether a record for this attempt already exists (the pending record). */
    recordStored: boolean;
  }): Promise<RouteResult> {
    let error = options.error;
    let recordStored = options.recordStored;

    const persistError = await persist(
      recordFor(options.state, options.targetAgentId, options.targetName, options.error),
      recordStored ? "outcome" : "record",
    );
    if (persistError) {
      error = error ? `${error} ${persistError}` : persistError;
    } else {
      recordStored = true;
    }

    const data: ReceiptData = {
      recordId,
      alias,
      state: options.state,
      targetAgentId: options.targetAgentId,
      targetName: options.targetName,
      hostId,
      messagePreview: buildMessagePreview(message),
      messageLength: message.length,
      bodyStored: recordStored,
      error,
      createdAt,
    };

    let receiptAppended = false;
    try {
      await deps.appendReceipt(input.currentAgentId, {
        id: receiptIdFor(recordId),
        data,
      });
      receiptAppended = true;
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
      receiptAppended,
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
      recordStored: false,
    });
  }

  // Routing is always to another agent: the caller can never be its own target.
  const candidates = agents.filter((agent) => agent.id !== input.currentAgentId);
  const resolution = resolveAlias(candidates, alias);
  if (resolution.kind !== "matched") {
    return finish({
      state: "failed",
      targetAgentId: null,
      targetName: null,
      error: describeResolutionError(resolution),
      recordStored: false,
    });
  }

  const targetName = resolution.name || agentDisplayName(resolution.agent);
  const targetAgentId = resolution.agent.id;

  // Persist the pending attempt before sending so a delivery can never happen
  // without a record of it, then append the outcome under the same id.
  const pendingError = await persist(recordFor("pending", targetAgentId, targetName, null), "record");
  if (pendingError) {
    return finish({
      state: "failed",
      targetAgentId,
      targetName,
      error: `${pendingError} Message was not delivered.`,
      recordStored: false,
    });
  }

  try {
    await deps.send(targetAgentId, message);
  } catch (sendError) {
    return finish({
      state: "failed",
      targetAgentId,
      targetName,
      error: `Delivery to ${targetName} failed: ${errorMessage(sendError)}`,
      recordStored: true,
    });
  }

  return finish({
    state: "queued",
    targetAgentId,
    targetName,
    error: null,
    recordStored: true,
  });
}
