import assert from "node:assert/strict";
import { test } from "node:test";
import {
  pressReply,
  replyButtonLabel,
  replyFailed,
  replyRowVisible,
  replySucceeded,
  submitReply,
  validateReplyText,
  type CardReplyState,
} from "./card-reply";

test("reply state goes idle -> composing -> sending -> sent", () => {
  let state: CardReplyState = "idle";
  assert.equal(replyRowVisible(state), false);
  state = pressReply(state);
  assert.equal(state, "composing");
  assert.equal(replyRowVisible(state), true);
  state = submitReply(state);
  assert.equal(state, "sending");
  assert.equal(pressReply(state), "sending");
  state = replySucceeded(state);
  assert.equal(state, "sent");
  assert.equal(replyRowVisible(state), false);
  assert.equal(replyButtonLabel(state), "Sent ✓");
});

test("a failed send stays open for another try", () => {
  const failed = replyFailed(submitReply(pressReply("idle")));
  assert.equal(failed, "failed");
  assert.equal(replyRowVisible(failed), true);
  assert.equal(replyButtonLabel(failed), "Reply again");
  assert.equal(pressReply(failed), "composing");
});

test("reply text is trimmed and empty or over-limit text is refused", () => {
  assert.deepEqual(validateReplyText("  hello  "), { ok: true, text: "hello" });
  assert.deepEqual(validateReplyText("   "), { ok: false, error: "Type a reply first." });
  const over = validateReplyText("x".repeat(4001));
  assert.equal(over.ok, false);
  if (!over.ok) assert.match(over.error, /4000/);
  assert.equal(validateReplyText("x".repeat(4000)).ok, true);
});
