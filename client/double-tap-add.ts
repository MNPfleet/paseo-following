export const DOUBLE_TAP_WINDOW_MS = 280;

export type PinFeedback = "pinned" | "unpinned";

export interface AddTapState {
  pendingAt: number | null;
  feedback: PinFeedback | null;
}

export const INITIAL_ADD_TAP: AddTapState = { pendingAt: null, feedback: null };

export type AddTapEvent =
  | { type: "tap"; at: number; pinned: boolean }
  | { type: "window-elapsed"; at: number }
  | { type: "feedback-elapsed" };

export type AddTapAction =
  | { kind: "none" }
  | { kind: "open-sheet" }
  | { kind: "toggle-pin"; pinned: boolean };

export function addTapReducer(
  state: AddTapState,
  event: AddTapEvent,
  windowMs = DOUBLE_TAP_WINDOW_MS,
): { state: AddTapState; action: AddTapAction } {
  switch (event.type) {
    case "tap": {
      if (state.pendingAt !== null && event.at - state.pendingAt <= windowMs) {
        return {
          state: { pendingAt: null, feedback: event.pinned ? "unpinned" : "pinned" },
          action: { kind: "toggle-pin", pinned: !event.pinned },
        };
      }
      return {
        state: { ...state, pendingAt: event.at, feedback: null },
        action: { kind: "none" },
      };
    }
    case "window-elapsed":
      if (state.pendingAt !== null && event.at - state.pendingAt >= windowMs) {
        return {
          state: { ...state, pendingAt: null },
          action: { kind: "open-sheet" },
        };
      }
      return { state, action: { kind: "none" } };
    case "feedback-elapsed":
      return { state: { ...state, feedback: null }, action: { kind: "none" } };
  }
}
