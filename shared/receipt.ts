import { z } from "zod";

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
  const collapsed = message.replace(/\s+/g, " ").trim();
  if (collapsed.length <= max) return collapsed;
  return `${collapsed.slice(0, Math.max(0, max - 1))}…`;
}

export interface FormattedReceipt {
  title: string;
  stateLabel: string;
  detail: string;
  targetActionLabel: string | null;
  footer: string | null;
}

/**
 * Pure presentation model for a routing receipt. Delivery states are limited to
 * queued/failed — a receipt never claims the target finished the work.
 */
export function formatReceipt(data: ReceiptData): FormattedReceipt {
  const recipient = data.targetName ?? data.alias;
  const workspaceNote = data.targetWorkspaceName ? ` in ${data.targetWorkspaceName}` : "";
  const stateLabel = data.state === "queued" ? "Queued" : "Failed";
  const title =
    data.state === "failed"
      ? `Could not route to ${recipient}${workspaceNote}`
      : `Routed to ${recipient}${workspaceNote}`;
  const detail =
    data.error ?? `${stateLabel} for delivery · ${data.messageLength} character${data.messageLength === 1 ? "" : "s"}`;
  const footer =
    data.state === "failed" && data.bodyStored
      ? "Message body was kept in the routing log for retry."
      : data.state === "queued"
        ? "Queued — delivered without interrupting the recipient."
        : null;
  return {
    title,
    stateLabel,
    detail,
    targetActionLabel:
      data.targetAgentId !== null ? `Open ${recipient}` : null,
    footer,
  };
}

export function receiptDeepLink(serverId: string, agentId: string): string {
  return `paseo://h/${encodeURIComponent(serverId)}/agent/${encodeURIComponent(agentId)}`;
}
