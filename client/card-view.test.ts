import assert from "node:assert/strict";
import { test } from "node:test";
import { cardMenuItems, cardViewReducer, INITIAL_CARD_VIEW } from "./card-view";

test("the Details link toggles the full tail open and shut", () => {
  const open = cardViewReducer(INITIAL_CARD_VIEW, { type: "toggle-details" });
  assert.equal(open.detailsExpanded, true);
  const shut = cardViewReducer(open, { type: "toggle-details" });
  assert.equal(shut.detailsExpanded, false);
});

test("... toggles the inline action row and hides it on the next tap", () => {
  const open = cardViewReducer(INITIAL_CARD_VIEW, { type: "toggle-menu" });
  assert.equal(open.menuOpen, true);
  const shut = cardViewReducer(open, { type: "toggle-menu" });
  assert.equal(shut.menuOpen, false);
});

test("the inline row holds Pin, Read aloud, and Open chat, and an action closes it", () => {
  assert.deepEqual(
    cardMenuItems({ pinned: false, readLabel: "Read aloud" }).map((item) => item.label),
    ["Pin", "Read aloud", "Open chat"],
  );
  assert.equal(cardMenuItems({ pinned: true, readLabel: "Speaking…" })[0].label, "Unpin");
  const open = cardViewReducer(INITIAL_CARD_VIEW, { type: "toggle-menu" });
  assert.equal(cardViewReducer(open, { type: "menu-action", action: "open" }).menuOpen, false);
});
