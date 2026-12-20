export interface ParticipantPickerState {
  open: boolean;
  query: string;
}

export type ParticipantPickerEvent =
  | { type: "toggle" }
  | { type: "close" }
  | { type: "query"; value: string }
  | { type: "key"; key: string };

export const INITIAL_PARTICIPANT_PICKER: ParticipantPickerState = {
  open: false,
  query: "",
};

export function participantPickerReducer(
  state: ParticipantPickerState,
  event: ParticipantPickerEvent,
): ParticipantPickerState {
  switch (event.type) {
    case "toggle":
      return state.open ? INITIAL_PARTICIPANT_PICKER : { open: true, query: state.query };
    case "close":
      return INITIAL_PARTICIPANT_PICKER;
    case "query":
      return { ...state, query: event.value };
    case "key":
      if (event.key === "Escape") return INITIAL_PARTICIPANT_PICKER;
      if (event.key === "Backspace" && state.query.length === 0) {
        return INITIAL_PARTICIPANT_PICKER;
      }
      return state;
  }
}
