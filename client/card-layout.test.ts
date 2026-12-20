import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardHeightFor,
  fixedChromeHeight,
  footerMaxHeight,
  middleMaxHeight,
  SKIM_CARD_HEIGHT,
} from "./card-layout";

test("Skim keeps the compact height for one and two cards", () => {
  assert.equal(cardHeightFor(1, "skim"), SKIM_CARD_HEIGHT);
  assert.ok(cardHeightFor(2, "skim") < SKIM_CARD_HEIGHT);
});

test("Full single card uses the footer budget", () => {
  const full = cardHeightFor(1, "full");
  assert.ok(full > SKIM_CARD_HEIGHT);
  assert.ok(full <= footerMaxHeight());
  assert.ok(middleMaxHeight(full) > middleMaxHeight(SKIM_CARD_HEIGHT));
});

test("two Full cards share the footer budget", () => {
  const fullTwo = cardHeightFor(2, "full");
  assert.equal(fullTwo, Math.floor((footerMaxHeight() - 80) / 2));
  assert.ok(fullTwo * 2 <= footerMaxHeight());
  assert.ok(fixedChromeHeight() > 0);
  assert.ok(middleMaxHeight(fullTwo) >= 48);
});

test("the middle shrinks when the reply editor or menu opens", () => {
  const card = cardHeightFor(1, "full");
  const middle = middleMaxHeight(card);
  assert.ok(middleMaxHeight(card, true) < middle);
  assert.ok(middleMaxHeight(card, false, true) < middle);
});
