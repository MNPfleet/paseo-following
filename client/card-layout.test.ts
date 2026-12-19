import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardMaxHeight,
  contentMaxHeight,
  footerMaxHeight,
  tailRowLimit,
} from "./card-layout";

test("two open cards get a shorter bound than one, and the footer fits both", () => {
  const one = cardMaxHeight(1, true);
  const two = cardMaxHeight(2, true);
  assert.ok(two < one);
  assert.ok(contentMaxHeight(two) < two);
  assert.ok(footerMaxHeight(true) >= two * 2);
});

test("an open reply editor shrinks the number of tail rows", () => {
  const content = contentMaxHeight(cardMaxHeight(1, true));
  const withoutReply = tailRowLimit(content, false);
  const withReply = tailRowLimit(content, true);
  assert.ok(withReply < withoutReply);
  assert.equal(tailRowLimit(0, true), 0);
});
