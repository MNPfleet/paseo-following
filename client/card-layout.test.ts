import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardMaxHeight,
  fixedChromeHeight,
  footerMaxHeight,
  middleMaxHeight,
  tailRowLimit,
} from "./card-layout";

test("two open cards get a shorter bound than one, and the footer fits both", () => {
  const one = cardMaxHeight(1, true);
  const two = cardMaxHeight(2, true);
  assert.ok(two < one);
  assert.ok(middleMaxHeight(two) < two);
  assert.ok(fixedChromeHeight() > 0);
  assert.ok(footerMaxHeight(true) >= two * 2);
});

test("the middle shrinks when the reply editor opens, and tail rows shrink too", () => {
  const card = cardMaxHeight(1, true);
  const middle = middleMaxHeight(card);
  assert.ok(middleMaxHeight(card, true) < middle);
  assert.ok(middleMaxHeight(card, false, true) < middle);
  assert.ok(tailRowLimit(middle, true) < tailRowLimit(middle, false));
  assert.equal(tailRowLimit(0, true), 0);
});
