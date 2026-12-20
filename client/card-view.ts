export type CardMenuActionId = "pin" | "read" | "open";

export interface CardMenuItem {
  id: CardMenuActionId;
  label: string;
  disabled: boolean;
}

export function cardMenuItems(input: {
  pinned: boolean;
  readLabel: string;
}): CardMenuItem[] {
  return [
    { id: "pin", label: input.pinned ? "Unpin" : "Pin", disabled: false },
    { id: "read", label: input.readLabel, disabled: false },
    { id: "open", label: "Open chat", disabled: false },
  ];
}

export type CardMode = "skim" | "full";

export interface CardViewState {
  mode: CardMode;
  /** The Skim/Full control stays hidden until the captain first touches the card. */
  touched: boolean;
  menuOpen: boolean;
}

export type CardViewEvent =
  | { type: "set-mode"; mode: CardMode }
  | { type: "toggle-details" }
  | { type: "toggle-menu" }
  | { type: "close-menu" }
  | { type: "menu-action"; action: CardMenuActionId };

export const INITIAL_CARD_VIEW: CardViewState = {
  mode: "skim",
  touched: false,
  menuOpen: false,
};

export function cardViewReducer(state: CardViewState, event: CardViewEvent): CardViewState {
  switch (event.type) {
    case "set-mode":
      return { ...state, mode: event.mode, touched: true };
    case "toggle-details":
      // The first body tap opens Full; later taps leave it alone so scrolling wins.
      return { ...state, mode: "full", touched: true };
    case "toggle-menu":
      return { ...state, menuOpen: !state.menuOpen };
    case "close-menu":
      return { ...state, menuOpen: false };
    case "menu-action":
      return { ...state, menuOpen: false };
  }
}

export interface CardContent<Message> {
  showSummary: boolean;
  messages: readonly Message[];
}

/**
 * Skim is summary-only; Full is the complete text of the messages it is given
 * (the card hands it exactly one) without the summary.
 */
export function cardContentFor<Message>(
  mode: CardMode,
  messages: readonly Message[],
  fullMessages: readonly Message[] = messages,
): CardContent<Message> {
  return mode === "full"
    ? { showSummary: false, messages: fullMessages }
    : { showSummary: true, messages: [] };
}
