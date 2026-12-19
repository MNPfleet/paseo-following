import { MAX_MESSAGE_CHARS } from "../shared/receipt";

export type CardReplyState = "idle" | "composing" | "sending" | "sent" | "failed";

export const QUICK_REPLIES = ["Continue", "Status?"] as const;

export function pressReply(state: CardReplyState): CardReplyState {
  if (state === "sending") return state;
  return state === "composing" ? "idle" : "composing";
}

export function submitReply(state: CardReplyState): CardReplyState {
  return state === "composing" ? "sending" : state;
}

export function replySucceeded(state: CardReplyState): CardReplyState {
  return state === "sending" ? "sent" : state;
}

export function replyFailed(state: CardReplyState): CardReplyState {
  return state === "sending" ? "failed" : state;
}

export function replyRowVisible(state: CardReplyState): boolean {
  return state === "composing" || state === "sending" || state === "failed";
}

export function replyButtonLabel(state: CardReplyState): string {
  switch (state) {
    case "composing":
      return "Cancel";
    case "sending":
      return "Sending…";
    case "sent":
      return "Sent ✓";
    case "failed":
      return "Reply again";
    default:
      return "Reply";
  }
}

export type ReplyValidation =
  | { ok: true; text: string }
  | { ok: false; error: string };

export function validateReplyText(text: string, max = MAX_MESSAGE_CHARS): ReplyValidation {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: "Type a reply first." };
  if (text.length > max) {
    return {
      ok: false,
      error: `Reply is too long: ${text.length} characters; the limit is ${max} characters.`,
    };
  }
  return { ok: true, text: trimmed };
}
