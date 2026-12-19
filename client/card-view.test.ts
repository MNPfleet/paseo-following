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

test("the ... menu holds Pin, Read aloud, Open chat, Mark seen, and Close", () => {
  assert.deepEqual(
    cardMenuItems({ pinned: false, canMarkSeen: false, readLabel: "Read aloud" }).map((item) => [
      item.label,
      item.disabled,
    ]),
    [
      ["Pin", false],
      ["Read aloud", false],
      ["Open chat", false],
      ["Mark seen", true],
      ["Close card", false],
    ],
  );
  const items = cardMenuItems({ pinned: true, canMarkSeen: true, readLabel: "Speaking…" });
  assert.equal(items[0].label, "Unpin");
  assert.equal(items[1].label, "Speaking…");
});
