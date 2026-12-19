export type ReadAloudState = "idle" | "loading" | "speaking";

/** Press starts a read; while loading or speaking the control is not a stop button. */
export function pressReadAloud(state: ReadAloudState): ReadAloudState {
  return state === "idle" ? "loading" : state;
}

export function readAloudLoaded(state: ReadAloudState): ReadAloudState {
  return state === "loading" ? "speaking" : state;
}

export function readAloudFinished(state: ReadAloudState): ReadAloudState {
  return state === "idle" ? state : "idle";
}

export function readAloudLabel(state: ReadAloudState): string {
  if (state === "loading") return "Preparing speech…";
  if (state === "speaking") return "Speaking…";
  return "Read aloud";
}
