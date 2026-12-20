import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardTimerEvent,
  cardTimerRemainingMs,
  openCardTimer,
  restoreCardTimer,
} from "./card-timer";

const MINUTE = 60_000;

test("interaction resets the idle clock", () => {
  const timeout = 2 * MINUTE;
  const opened = openCardTimer(0);
  assert.equal(cardTimerRemainingMs(opened, 90_000, timeout), 30_000);
  const touched = cardTimerEvent(opened, { type: "interact", at: 90_000 });
  assert.equal(cardTimerRemainingMs(touched, 90_000, timeout), 2 * MINUTE);
  assert.equal(cardTimerEvent(touched, { type: "tick", at: 200_000 }, timeout).closed, false);
});

test("expiry closes the card as idle", () => {
  const timeout = 2 * MINUTE;
  const opened = openCardTimer(0);
  assert.equal(cardTimerEvent(opened, { type: "tick", at: 119_999 }, timeout).closed, false);
  const expired = cardTimerEvent(opened, { type: "tick", at: 120_000 }, timeout);
  assert.equal(expired.closed, true);
  assert.equal(expired.closeReason, "idle");
});

test("opening the full chat or sending a reply closes the card at once", () => {
  const opened = openCardTimer(0);
  const openedChat = cardTimerEvent(opened, { type: "open-chat", at: 1 });
  assert.deepEqual([openedChat.closed, openedChat.closeReason], [true, "opened-chat"]);
  const replied = cardTimerEvent(opened, { type: "reply-sent", at: 1 });
  assert.deepEqual([replied.closed, replied.closeReason], [true, "replied"]);
});

test("a restored card obeys the same timer", () => {
  const timeout = MINUTE;
  const restored = restoreCardTimer(5 * MINUTE);
  assert.equal(cardTimerRemainingMs(restored, 5 * MINUTE, timeout), timeout);
  assert.equal(cardTimerEvent(restored, { type: "tick", at: 6 * MINUTE }, timeout).closeReason, "idle");
});

test("off never closes on a tick", () => {
  const opened = openCardTimer(0);
  assert.equal(cardTimerRemainingMs(opened, 1e12, null), Number.POSITIVE_INFINITY);
  assert.equal(cardTimerEvent(opened, { type: "tick", at: 1e12 }, null).closed, false);
});
