import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardMaxHeight,
  fixedChromeHeight,
  footerMaxHeight,
  middleMaxHeight,
} from "./card-layout";

test("two open cards get a shorter bound than one, and the footer fits both", () => {
  const one = cardMaxHeight(1);
  const two = cardMaxHeight(2);
  assert.ok(two < one);
  assert.ok(middleMaxHeight(two) < two);
  assert.ok(fixedChromeHeight() > 0);
  assert.ok(footerMaxHeight() >= two * 2);
});

test("Full grows a single card, shares the cap between two, and leaves Skim alone", () => {
  const skimOne = cardMaxHeight(1);
  const skimTwo = cardMaxHeight(2);
  const fullOne = cardMaxHeight(1, true);
  const fullTwo = cardMaxHeight(2, true);
  assert.ok(fullOne > skimOne);
  assert.equal(cardMaxHeight(1), skimOne);
  assert.equal(cardMaxHeight(2), skimTwo);
  assert.ok(fullTwo * 2 <= footerMaxHeight());
  assert.ok(middleMaxHeight(fullOne) > middleMaxHeight(skimOne));
});

test("the middle shrinks when the reply editor opens, and tail rows shrink too", () => {
  const card = cardMaxHeight(1);
  const middle = middleMaxHeight(card);
  assert.ok(middleMaxHeight(card, true) < middle);
  assert.ok(middleMaxHeight(card, false, true) < middle);
});
