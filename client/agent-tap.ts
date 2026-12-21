import { DOUBLE_TAP_WINDOW_MS } from "./double-tap-add";

export interface AgentTapState {
  pendingAgentId: string | null;
  pendingAt: number | null;
}

export const INITIAL_AGENT_TAP: AgentTapState = {
  pendingAgentId: null,
  pendingAt: null,
};

export type AgentTapEvent =
  | { type: "tap"; agentId: string; at: number }
  | { type: "window-elapsed"; at: number }
  | { type: "long-press"; agentId: string };

export type AgentTapAction =
  | { kind: "open-card"; agentId: string }
  | { kind: "open-session"; agentId: string }
  | { kind: "add-card"; agentId: string };

export function agentTapReducer(
  state: AgentTapState,
  event: AgentTapEvent,
  windowMs = DOUBLE_TAP_WINDOW_MS,
): { state: AgentTapState; actions: AgentTapAction[] } {
  if (event.type === "tap") {
    if (
      state.pendingAgentId === event.agentId &&
      state.pendingAt !== null &&
      event.at - state.pendingAt <= windowMs
    ) {
      return {
        state: INITIAL_AGENT_TAP,
        actions: [{ kind: "open-session", agentId: event.agentId }],
      };
    }
    // Optimistic: the card opens on the first tap; the window only decides
    // whether a second tap upgrades it to the session.
    return {
      state: { pendingAgentId: event.agentId, pendingAt: event.at },
      actions: [{ kind: "open-card", agentId: event.agentId }],
    };
  }
  if (event.type === "window-elapsed") {
    if (state.pendingAt === null || event.at - state.pendingAt < windowMs) {
      return { state, actions: [] };
    }
    return { state: INITIAL_AGENT_TAP, actions: [] };
  }
  return {
    state: INITIAL_AGENT_TAP,
    actions: [{ kind: "add-card", agentId: event.agentId }],
  };
}

export const LONG_PRESS_SUPPRESSION_MS = 250;
export type TapSuppression = Readonly<Record<string, number>>;

export function isTapSuppressed(
  suppression: TapSuppression,
  agentId: string,
  now: number,
): boolean {
  return (suppression[agentId] ?? 0) > now;
}

export function suppressTarget(
  suppression: TapSuppression,
  agentId: string,
  now: number,
  ms = LONG_PRESS_SUPPRESSION_MS,
): TapSuppression {
  return { ...suppression, [agentId]: now + ms };
}
