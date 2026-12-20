import assert from "node:assert/strict";
import { test } from "node:test";
import {
  INITIAL_PARTICIPANT_PICKER,
  participantPickerReducer,
} from "./participant-picker";

test("the Add agent chip toggles the picker open and shut", () => {
  const open = participantPickerReducer(INITIAL_PARTICIPANT_PICKER, { type: "toggle" });
  assert.equal(open.open, true);
  const shut = participantPickerReducer(open, { type: "toggle" });
  assert.deepEqual(shut, INITIAL_PARTICIPANT_PICKER);
});

test("the close control dismisses the picker and clears the query", () => {
  const typed = participantPickerReducer(
    { open: true, query: "" },
    { type: "query", value: "ellis" },
  );
  assert.deepEqual(participantPickerReducer(typed, { type: "close" }), INITIAL_PARTICIPANT_PICKER);
});

test("Escape and backspace on an empty query cancel the picker", () => {
  const open = { open: true, query: "" };
  assert.deepEqual(participantPickerReducer(open, { type: "key", key: "Escape" }), INITIAL_PARTICIPANT_PICKER);
  assert.deepEqual(
    participantPickerReducer(open, { type: "key", key: "Backspace" }),
    INITIAL_PARTICIPANT_PICKER,
  );
  assert.deepEqual(
    participantPickerReducer({ open: true, query: "x" }, { type: "key", key: "Backspace" }),
    { open: true, query: "x" },
  );
});
