import { randomUUID } from "node:crypto";
import { parseRouteArgs, TO_USAGE } from "../shared/parse";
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
  type AliasResolution,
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
  /** A target chosen in the composer picker; used when `args` carries no alias. */
  selectedTargetId?: string | null;
  /** The picker/room selection wins even when the message starts with an agent-like token. */
  forceSelectedTarget?: boolean;
}

interface TargetRef {
  agentId: string;
  name: string;
  workspaceId: string | null;
  workspaceName: string | null;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === "string" ? error : "Routing failed.";
}

function receiptIdFor(recordId: string): string {
  return `to-router-${recordId}`;
}

export async function handleRoute(input: RouteInput, deps: RouteDeps): Promise<RouteResult> {
  const rawArgs = input.args.trim();
  const selectedTargetId = input.selectedTargetId?.trim() || null;

  const usageResult = (): RouteResult => ({
    status: "failed",
    state: "failed",
    recordId: null,
    targetAgentId: null,
    targetName: null,
    error: TO_USAGE,
    usage: true,
    receiptAppended: null,
  });

  if (rawArgs.length === 0) return usageResult();

  let alias = "";
  let message = rawArgs;
  let explicit = false;

  // Without a picker selection the alias is required, so usage can be checked
  // before any agent lookup.
  if (!selectedTargetId) {
    const parsed = parseRouteArgs(rawArgs);
    if (!parsed.ok) return usageResult();
    alias = parsed.alias;
    message = parsed.message;
    explicit = true;
  }

  const now = deps.now ?? (() => new Date().toISOString());
  const randomId = deps.randomId ?? randomUUID;
  const recordId = randomId();
  const createdAt = now();
  const hostId = input.hostId || null;

  function recordFor(
    state: DeliveryState,
    target: TargetRef | null,
    error: string | null,
  ): RoutingRecord {
    return {
      id: recordId,
      createdAt,
      currentAgentId: input.currentAgentId,
      workspaceId: input.workspaceId,
      hostId,
      alias,
      targetAgentId: target?.agentId ?? null,
      targetName: target?.name ?? null,
      targetWorkspaceId: target?.workspaceId ?? null,
      targetWorkspaceName: target?.workspaceName ?? null,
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
    target: TargetRef | null;
    error: string | null;
    /** Whether a record for this attempt already exists (the pending record). */
    recordStored: boolean;
  }): Promise<RouteResult> {
    let error = options.error;
    let recordStored = options.recordStored;

    const persistError = await persist(
      recordFor(options.state, options.target, options.error),
      recordStored ? "outcome" : "record",
    );
    if (persistError) {
      error = error ? `${error} ${persistError}` : persistError;
    } else {
      recordStored = true;
    }

    const targetWorkspaceName =
      options.target?.workspaceId && options.target.workspaceId !== input.workspaceId
        ? (options.target.workspaceName ?? options.target.workspaceId)
        : null;

    const data: ReceiptData = {
      recordId,
      alias,
      state: options.state,
      targetAgentId: options.target?.agentId ?? null,
      targetName: options.target?.name ?? null,
      targetWorkspaceName,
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
      targetAgentId: options.target?.agentId ?? null,
      targetName: options.target?.name ?? null,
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
      target: null,
      error: `Could not list agents: ${errorMessage(listError)}`,
      recordStored: false,
    });
  }

  const resolveOptions = {
    currentAgentId: input.currentAgentId,
    currentWorkspaceId: input.workspaceId,
  } as const;

  if (selectedTargetId && !input.forceSelectedTarget) {
    if (rawArgs.startsWith("@")) {
      const parsed = parseRouteArgs(rawArgs);
      if (!parsed.ok) return usageResult();
      alias = parsed.alias;
      message = parsed.message;
      explicit = true;
    } else {
      const split = /^(\S+)\s+([\s\S]*)$/.exec(rawArgs);
      const head = split?.[1].replace(/^@+/, "") ?? "";
      const rest = split?.[2].trim() ?? "";
      // A leading token that strongly names an agent is explicit routing;
      // otherwise the whole text is the message for the selected target.
      if (head && rest) {
        const strong = resolveAlias(agents, head, { ...resolveOptions, maxMatch: "prefix" });
        if (strong.kind !== "not_found") {
          alias = head;
          message = rest;
          explicit = true;
        }
      }
    }
  }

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

  let resolution: AliasResolution;
  if (explicit) {
    resolution = resolveAlias(agents, alias, resolveOptions);
  } else {
    const selected = agents.find((agent) => agent.id === selectedTargetId);
    if (!selected) {
      return finish({
        state: "failed",
        target: null,
        error: `The selected target (${selectedTargetId}) is no longer available. Pick another agent from the /to target picker.`,
        recordStored: false,
      });
    }
    const name = agentDisplayName(selected);
    if (selected.id === input.currentAgentId) {
      return finish({
        state: "failed",
        target: null,
        error: "You cannot route a message to yourself. Pick another agent from the /to target picker.",
        recordStored: false,
      });
    }
    alias = name;
    if (selected.archivedAt) {
      return finish({
        state: "failed",
        target: null,
        error: `The selected target "${name}" is archived. Pick another agent from the /to target picker.`,
        recordStored: false,
      });
    }
    if (selected.providerUnavailable === true || selected.status === "closed") {
      return finish({
        state: "failed",
        target: { agentId: selected.id, name, workspaceId: selected.workspaceId ?? null, workspaceName: selected.workspaceName ?? null },
        error: `Agent "${name}" is unreachable right now.`,
        recordStored: false,
      });
    }
    resolution = { kind: "matched", alias, agent: selected, name, match: "exact" };
  }

  if (resolution.kind !== "matched") {
    return finish({
      state: "failed",
      target: null,
      error: describeResolutionError(resolution),
      recordStored: false,
    });
  }

  const target: TargetRef = {
    agentId: resolution.agent.id,
    name: resolution.name || agentDisplayName(resolution.agent),
    workspaceId: resolution.agent.workspaceId ?? null,
    workspaceName: resolution.agent.workspaceName ?? null,
  };

  // Persist the pending attempt before sending so a delivery can never happen
  // without a record of it, then append the outcome under the same id.
  const pendingError = await persist(recordFor("pending", target, null), "record");
  if (pendingError) {
    return finish({
      state: "failed",
      target,
      error: `${pendingError} Message was not delivered.`,
      recordStored: false,
    });
  }

  try {
    await deps.send(target.agentId, message);
  } catch (sendError) {
    return finish({
      state: "failed",
      target,
      error: `Delivery to ${target.name} failed: ${errorMessage(sendError)}`,
      recordStored: true,
    });
  }

  return finish({
    state: "queued",
    target,
    error: null,
    recordStored: true,
  });
}
