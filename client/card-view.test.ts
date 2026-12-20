import assert from "node:assert/strict";
import { test } from "node:test";
import { cardContentFor, cardMenuItems, cardViewReducer, INITIAL_CARD_VIEW } from "./card-view";

test("Skim is the default, the control starts hidden, and the first press reveals it", () => {
  assert.equal(INITIAL_CARD_VIEW.mode, "skim");
  assert.equal(INITIAL_CARD_VIEW.touched, false);
  const firstPress = cardViewReducer(INITIAL_CARD_VIEW, { type: "toggle-details" });
  assert.equal(firstPress.mode, "full");
  assert.equal(firstPress.touched, true);
  const secondPress = cardViewReducer(firstPress, { type: "toggle-details" });
  assert.equal(secondPress.mode, "full");
  const backToSkim = cardViewReducer(secondPress, { type: "set-mode", mode: "skim" });
  assert.equal(backToSkim.mode, "skim");
  const backToFull = cardViewReducer(backToSkim, { type: "set-mode", mode: "full" });
  assert.equal(backToFull.mode, "full");
  assert.equal(backToFull.touched, true);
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

test("Skim shows the summary and no rows; Full shows every row and no summary", () => {
  const rows = [{ id: "1" }, { id: "2" }, { id: "3" }];
  assert.deepEqual(cardContentFor("skim", rows), { showSummary: true, messages: [] });
  assert.deepEqual(cardContentFor("full", rows), { showSummary: false, messages: rows });
});
