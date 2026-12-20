import type { RoutingRecord } from "./store";

export interface ReplyDeliveryResult {
  ok: boolean;
  error: string | null;
  warning: string | null;
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Unknown error.";
}

/**
 * Pending record -> send -> outcome record. If the outcome cannot be saved after
 * a successful send, the result is still ok (with a warning) so the client never
 * retries and delivers the message twice.
 */
export async function deliverReply(
  record: RoutingRecord,
  deps: {
    send(): Promise<void>;
    persist(record: RoutingRecord): Promise<void>;
  },
): Promise<ReplyDeliveryResult> {
  try {
    await deps.persist({ ...record, deliveryState: "pending", error: null });
  } catch (persistError) {
    return {
      ok: false,
      error: `Reply was not sent: the routing record could not be saved: ${messageOf(persistError)}`,
      warning: null,
    };
  }

  try {
    await deps.send();
  } catch (sendError) {
    await deps
      .persist({ ...record, deliveryState: "failed", error: messageOf(sendError) })
      .catch(() => {});
    return { ok: false, error: `Reply failed: ${messageOf(sendError)}`, warning: null };
  }

  try {
    await deps.persist({ ...record, deliveryState: "queued", error: null });
  } catch (persistError) {
    return {
      ok: true,
      error: null,
      warning: `Reply was delivered, but the routing record could not be saved: ${messageOf(persistError)}`,
    };
  }
  return { ok: true, error: null, warning: null };
}
