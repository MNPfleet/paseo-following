import assert from "node:assert/strict";
import { test } from "node:test";
import { cardMaxHeight, footerMaxHeight, messageListMaxHeight } from "./card-layout";

test("two open cards get a shorter bound than one, and the list fits inside", () => {
  const one = cardMaxHeight(1, true);
  const two = cardMaxHeight(2, true);
  assert.ok(two < one);
  assert.ok(messageListMaxHeight(two) < two);
  assert.ok(messageListMaxHeight(0) >= 48);
  assert.ok(footerMaxHeight(true) >= two * 2);
});
