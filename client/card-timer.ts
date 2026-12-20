export type CardCloseReason = "idle" | "opened-chat" | "replied";

export interface CardTimerState {
  /** Last interaction with the card, in ms since epoch. */
  lastActivityAt: number;
  closed: boolean;
  closeReason: CardCloseReason | null;
}

export type CardTimerEvent =
  | { type: "interact"; at: number }
  | { type: "open-chat"; at: number }
  | { type: "reply-sent"; at: number }
  | { type: "tick"; at: number };

/** An open card starts its clock now; a restored card starts it the same way. */
export function openCardTimer(now: number): CardTimerState {
  return { lastActivityAt: now, closed: false, closeReason: null };
}

export const restoreCardTimer = openCardTimer;

/** Milliseconds until the idle close; Infinity when the timer is off or closed. */
export function cardTimerRemainingMs(
  state: CardTimerState,
  now: number,
  timeoutMs: number | null,
): number {
  if (state.closed || timeoutMs === null) return Number.POSITIVE_INFINITY;
  return Math.max(0, state.lastActivityAt + timeoutMs - now);
}

/**
 * The whole timer: interaction resets it, a tick closes it once idle, and the
 * two captain actions close it at once.
 */
export function cardTimerEvent(
  state: CardTimerState,
  event: CardTimerEvent,
  timeoutMs: number | null = null,
): CardTimerState {
  if (state.closed) return state;
  switch (event.type) {
    case "interact":
      return { ...state, lastActivityAt: event.at };
    case "open-chat":
      return { ...state, closed: true, closeReason: "opened-chat" };
    case "reply-sent":
      return { ...state, closed: true, closeReason: "replied" };
    case "tick":
      return cardTimerRemainingMs(state, event.at, timeoutMs) <= 0
        ? { ...state, closed: true, closeReason: "idle" }
        : state;
  }
}
