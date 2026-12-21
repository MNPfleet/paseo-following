import assert from "node:assert/strict";
import { test } from "node:test";
import { annotatePlainText } from "./annotate-message";

test("spans are exact offsets into the plain text and never overlap", () => {
  const text = "Critical: keep the API stable. Want me to add a test? I recommend we ship it.";
  const spans = annotatePlainText(text);
  assert.ok(spans.length > 0);
  for (const span of spans) assert.equal(text.slice(span.start, span.end), span.text);
  for (let index = 1; index < spans.length; index += 1) {
    assert.ok(spans[index - 1].end <= spans[index].start);
  }
});

test("no span crosses a newline", () => {
  const spans = annotatePlainText("Critical risk one\nCritical risk two");
  assert.ok(spans.length > 0);
  for (const span of spans) assert.equal(span.text.includes("\n"), false);
});

test("clause extraction picks the trigger clause, not the whole sentence", () => {
  const text = "The build is green, but the deploy failed because the token expired.";
  const [span] = annotatePlainText(text);
  assert.ok(span);
  assert.match(span.text, /deploy failed/);
  assert.doesNotMatch(span.text, /build is green/);
  assert.ok(span.text.length <= 60);
});

test("a long trigger clause is capped at about 60 characters", () => {
  const text = `This is a very long sentence with a lot of context words before the critical problem ${"and more words ".repeat(12)}which must be fixed.`;
  const [span] = annotatePlainText(text);
  assert.ok(span);
  assert.ok(span.text.length <= 60);
  assert.match(span.text, /critical|problem|must/);
});

test("cap, merge, and priority keep at most three non-overlapping spans", () => {
  const capped = annotatePlainText("I recommend A.\nShould I do B?\nRisk C.\nI recommend D.");
  assert.equal(capped.length, 3);
  assert.equal(capped.some((span) => span.type === "decision"), true);

  const [merged] = annotatePlainText("Risk one. Risk two.");
  assert.match(merged.text, /Risk one\. Risk two\./);

  const [priority] = annotatePlainText("I recommend we approve?");
  assert.equal(priority.type, "decision");
});

test("empty input returns no spans", () => {
  assert.deepEqual(annotatePlainText(""), []);
  assert.deepEqual(annotatePlainText("   \n\n"), []);
  assert.deepEqual(annotatePlainText("Just a plain neutral line"), []);
});

test("a merge never pushes a span past the length cap", () => {
  const text = `Risk ${"a".repeat(30)}. Risk ${"b".repeat(30)}.`;
  const spans = annotatePlainText(text);
  assert.ok(spans.length >= 2);
  for (const span of spans) assert.ok(span.text.length <= 60);
});

test("a sentence starting with should stays a question", () => {
  const [span] = annotatePlainText("Should I do it?");
  assert.ok(span);
  assert.equal(span.type, "question");
});
