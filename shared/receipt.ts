import { z } from "zod";
import { collapseWhitespace, truncateWithEllipsis } from "./text";
import { agentStatusView } from "./agent-status";

export const RECEIPT_KIND = "to-route-receipt";
export const RECEIPT_VERSION = 1;

/**
 * One limit for both delivery and storage: a longer message is refused, never
 * silently truncated, so what the recipient gets is exactly what the log keeps.
 */
export const MAX_MESSAGE_CHARS = 4000;

/** Delivery states a routing record can hold; `pending` is written before the send. */
export const DeliveryStateSchema = z.enum(["pending", "queued", "failed"]);
export type DeliveryState = z.infer<typeof DeliveryStateSchema>;

/** Receipts only ever describe a completed attempt. */
export const ReceiptStateSchema = z.enum(["queued", "failed"]);
export type ReceiptState = z.infer<typeof ReceiptStateSchema>;

export const ReceiptDataSchema = z.object({
  recordId: z.string(),
  alias: z.string(),
  state: ReceiptStateSchema,
  targetAgentId: z.string().nullable(),
  targetName: z.string().nullable(),
  /** Set only when the target lives in a different workspace than the caller. */
  targetWorkspaceName: z.string().nullable().optional(),
  hostId: z.string().nullable(),
  messagePreview: z.string(),
  messageLength: z.number().int().nonnegative(),
  bodyStored: z.boolean(),
  error: z.string().nullable(),
  createdAt: z.string(),
});
export type ReceiptData = z.infer<typeof ReceiptDataSchema>;

export const RouteResultSchema = z.object({
  status: z.enum(["routed", "failed"]),
  state: ReceiptStateSchema,
  recordId: z.string().nullable(),
  targetAgentId: z.string().nullable(),
  targetName: z.string().nullable(),
  error: z.string().nullable(),
  usage: z.boolean().optional(),
  /** true/false when a receipt append was attempted; null when none was attempted. */
  receiptAppended: z.boolean().nullable(),
});
export type RouteResult = z.infer<typeof RouteResultSchema>;

export const RECEIPT_PREVIEW_CHARS = 240;

export function buildMessagePreview(message: string, max = RECEIPT_PREVIEW_CHARS): string {
  return truncateWithEllipsis(collapseWhitespace(message), max);
}

/** What the target agent is doing right now, read from the live client state. */
export interface LiveTargetState {
  status: string;
  lastActivityAt?: string | null;
}

export type ReceiptStateCode =
  | "queued"
  | "starting"
  | "working"
  | "idle"
  | "error"
  | "unreachable"
  | "failed";

export interface ReceiptStateView {
  code: ReceiptStateCode;
  label: string;
}

/**
 * Maps the stored receipt plus the target's live status to what is actually
 * known. A queued message stays Queued until the target has activity newer than
 * the receipt; idle after that means the turn ended, never that the work is done.
 */
export function deriveReceiptState(
  data: ReceiptData,
  live?: LiveTargetState | null,
): ReceiptStateView {
  if (data.state === "failed") return { code: "failed", label: "Failed" };
  if (!live) return { code: "queued", label: "Queued" };
  const view = agentStatusView(live.status);
  if (view.unreachable) return { code: "unreachable", label: view.label };
  if (live.status === "error") return { code: "error", label: view.label };
  if (live.status === "initializing") return { code: "starting", label: view.label };
  if (live.status === "running") return { code: "working", label: "Working" };
  if (live.status === "idle") {
    const activity = live.lastActivityAt ? Date.parse(live.lastActivityAt) : 0;
    const receiptAt = Date.parse(data.createdAt);
    return activity > receiptAt
      ? { code: "idle", label: view.label }
      : { code: "queued", label: "Queued" };
  }
  return { code: "queued", label: "Queued" };
}

function stateDetail(state: ReceiptStateCode): string {
  switch (state) {
    case "queued":
      return "Queued for delivery";
    case "starting":
      return "Target is starting";
    case "working":
      return "Target is working on it";
    case "idle":
      return "Target is idle";
    case "error":
      return "Target reported an error";
    case "unreachable":
      return "Target is unreachable";
    case "failed":
      return "Failed";
  }
}

function stateFooter(data: ReceiptData, state: ReceiptStateCode): string | null {
  if (data.state === "failed") {
    return data.bodyStored ? "Message body was kept in the routing log for retry." : null;
  }
  switch (state) {
    case "queued":
      return "Queued — will be delivered without interrupting the recipient.";
    case "starting":
    case "working":
      return "The target's turn is in progress.";
    case "idle":
      return "The target's turn has ended.";
    case "unreachable":
      return "The target is not reachable right now.";
    default:
      return null;
  }
}

export interface FormattedReceipt {
  title: string;
  stateLabel: string;
  stateCode: ReceiptStateCode;
  detail: string;
  targetActionLabel: string | null;
  footer: string | null;
}

/**
 * Pure presentation model for a routing receipt. It reflects the target's live
 * state when one is supplied and never claims the target answered or finished.
 */
export function formatReceipt(
  data: ReceiptData,
  live?: LiveTargetState | null,
): FormattedReceipt {
  const recipient = data.targetName ?? data.alias;
  const workspaceNote = data.targetWorkspaceName ? ` in ${data.targetWorkspaceName}` : "";
  const state = deriveReceiptState(data, live);
  const title =
    data.state === "failed"
      ? `Could not route to ${recipient}${workspaceNote}`
      : `Routed to ${recipient}${workspaceNote}`;
  const detail =
    data.error ??
    `${stateDetail(state.code)} · ${data.messageLength} character${data.messageLength === 1 ? "" : "s"}`;
  return {
    title,
    stateLabel: state.label,
    stateCode: state.code,
    detail,
    targetActionLabel:
      data.targetAgentId !== null ? `Open ${recipient}` : null,
    footer: stateFooter(data, state.code),
  };
}

export function receiptDeepLink(serverId: string, agentId: string): string {
  return `paseo://h/${encodeURIComponent(serverId)}/agent/${encodeURIComponent(agentId)}`;
}
