import assert from "node:assert/strict";
import { test } from "node:test";
import { cardMenuItems, cardViewReducer, INITIAL_CARD_VIEW } from "./card-view";

test("the Details link toggles the full tail open and shut", () => {
  const open = cardViewReducer(INITIAL_CARD_VIEW, { type: "toggle-details" });
  assert.equal(open.detailsExpanded, true);
  const shut = cardViewReducer(open, { type: "toggle-details" });
  assert.equal(shut.detailsExpanded, false);
});

test("the ... menu opens, runs an action, and closes", () => {
  const menu = cardViewReducer(INITIAL_CARD_VIEW, { type: "toggle-menu" });
  assert.equal(menu.menuOpen, true);
  const after = cardViewReducer(menu, { type: "menu-action", action: "pin" });
  assert.equal(after.menuOpen, false);
  assert.equal(cardViewReducer(menu, { type: "close-menu" }).menuOpen, false);
});

test("menu actions are Pin/Unpin, Mark seen, and Close, with Mark seen gated", () => {
  assert.deepEqual(
    cardMenuItems({ pinned: false, canMarkSeen: false }).map((item) => [item.label, item.disabled]),
    [
      ["Pin", false],
      ["Mark seen", true],
      ["Close card", false],
    ],
  );
  assert.equal(cardMenuItems({ pinned: true, canMarkSeen: true })[0].label, "Unpin");
});
