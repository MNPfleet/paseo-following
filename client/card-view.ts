export interface CardViewState {
  detailsExpanded: boolean;
}

export type CardViewEvent = { type: "toggle-details" };

export const INITIAL_CARD_VIEW: CardViewState = { detailsExpanded: false };

export function cardViewReducer(state: CardViewState, event: CardViewEvent): CardViewState {
  switch (event.type) {
    case "toggle-details":
      return { ...state, detailsExpanded: !state.detailsExpanded };
  }
}
