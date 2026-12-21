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
    const actions: AgentTapAction[] =
      state.pendingAgentId !== null
        ? [{ kind: "open-card", agentId: state.pendingAgentId }]
        : [];
    return {
      state: { pendingAgentId: event.agentId, pendingAt: event.at },
      actions,
    };
  }
  if (event.type === "window-elapsed") {
    if (
      state.pendingAgentId === null ||
      state.pendingAt === null ||
      event.at - state.pendingAt < windowMs
    ) {
      return { state, actions: [] };
    }
    return {
      state: INITIAL_AGENT_TAP,
      actions: [{ kind: "open-card", agentId: state.pendingAgentId }],
    };
  }
  const actions: AgentTapAction[] =
    state.pendingAgentId !== null
      ? [{ kind: "open-card", agentId: state.pendingAgentId }]
      : [];
  actions.push({ kind: "add-card", agentId: event.agentId });
  return { state: INITIAL_AGENT_TAP, actions };
}
