export type CardMenuActionId = "pin" | "read" | "open" | "mark-seen" | "close";

export interface CardMenuItem {
  id: CardMenuActionId;
  label: string;
  disabled: boolean;
}

export function cardMenuItems(input: {
  pinned: boolean;
  canMarkSeen: boolean;
  readLabel: string;
}): CardMenuItem[] {
  return [
    { id: "pin", label: input.pinned ? "Unpin" : "Pin", disabled: false },
    { id: "read", label: input.readLabel, disabled: false },
    { id: "open", label: "Open chat", disabled: false },
    { id: "mark-seen", label: "Mark seen", disabled: !input.canMarkSeen },
    { id: "close", label: "Close card", disabled: false },
  ];
}

export interface CardViewState {
  detailsExpanded: boolean;
  menuOpen: boolean;
}

export type CardViewEvent =
  | { type: "toggle-details" }
  | { type: "toggle-menu" }
  | { type: "close-menu" }
  | { type: "menu-action"; action: CardMenuActionId };

export const INITIAL_CARD_VIEW: CardViewState = {
  detailsExpanded: false,
  menuOpen: false,
};

export function cardViewReducer(state: CardViewState, event: CardViewEvent): CardViewState {
  switch (event.type) {
    case "toggle-details":
      return { ...state, detailsExpanded: !state.detailsExpanded };
    case "toggle-menu":
      return { ...state, menuOpen: !state.menuOpen };
    case "close-menu":
      return { ...state, menuOpen: false };
    case "menu-action":
      return { ...state, menuOpen: false };
  }
}
