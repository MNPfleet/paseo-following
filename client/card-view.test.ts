import assert from "node:assert/strict";
import { test } from "node:test";
import { cardViewReducer, INITIAL_CARD_VIEW } from "./card-view";

test("the Details link toggles the full tail open and shut", () => {
  const open = cardViewReducer(INITIAL_CARD_VIEW, { type: "toggle-details" });
  assert.equal(open.detailsExpanded, true);
  const shut = cardViewReducer(open, { type: "toggle-details" });
  assert.equal(shut.detailsExpanded, false);
});
