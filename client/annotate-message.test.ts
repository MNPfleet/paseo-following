import assert from "node:assert/strict";
import { test } from "node:test";
import {
  annotateMessage,
  buildAnnotatedSegments,
  normalizeAnnotationText,
} from "./annotate-message";

test("markdown is stripped before annotation", () => {
  const raw = "# **Bold** [link](https://x) `code`\n```ts\nconst x = 1;\n```\nplain";
  assert.equal(normalizeAnnotationText(raw), "Bold link code\n\nplain");
});

test("spans are exact offsets into the displayed plain text", () => {
  const raw = "**Critical:** the deploy failed, so retry.";
  const shown = normalizeAnnotationText(raw);
  const spans = annotateMessage(raw);
  assert.ok(spans.length > 0);
  for (const span of spans) {
    assert.equal(shown.slice(span.start, span.end), span.text);
    assert.doesNotMatch(span.text, /\*\*|`/);
  }
});

test("no span crosses a newline", () => {
  const spans = annotateMessage("Critical risk one\nCritical risk two");
  assert.ok(spans.length > 0);
  for (const span of spans) assert.equal(span.text.includes("\n"), false);
});

test("clause extraction picks the trigger clause, not the whole sentence", () => {
  const raw = "The build is green, but the deploy failed because the token expired.";
  const [span] = annotateMessage(raw);
  assert.ok(span);
  assert.match(span.text, /deploy failed/);
  assert.doesNotMatch(span.text, /build is green/);
  assert.ok(span.text.length <= 80);
});

test("a long trigger clause is capped at about 80 characters", () => {
  const raw = `This is a very long sentence with a lot of context words before the critical problem ${"and more words ".repeat(12)}which must be fixed.`;
  const [span] = annotateMessage(raw);
  assert.ok(span);
  assert.ok(span.text.length <= 80);
  assert.match(span.text, /critical|problem|must/);
});

test("cap, merge, and priority keep at most three non-overlapping spans", () => {
  const capped = annotateMessage(
    "I recommend A.\nShould I do B?\nRisk C.\nI recommend D.",
  );
  assert.equal(capped.length, 3);
  assert.equal(capped.some((span) => span.type === "decision"), true);

  const [merged] = annotateMessage("Risk one. Risk two.");
  assert.match(merged.text, /Risk one\. Risk two\./);

  const [priority] = annotateMessage("I recommend we approve?");
  assert.equal(priority.type, "decision");
});

test("a line with a highlight stays fully opaque, pure context lines dim", () => {
  const raw = "Intro.\nPlain context.\nContext sentence. This is critical.";
  const shown = normalizeAnnotationText(raw);
  const segments = buildAnnotatedSegments(shown, annotateMessage(raw));
  assert.equal(segments.map((segment) => segment.text).join(""), shown);
  assert.equal(segments.find((segment) => segment.text.includes("Plain context"))?.dimmed, true);
  assert.equal(segments.find((segment) => segment.text.includes("Context sentence"))?.dimmed, false);
  assert.equal(segments.find((segment) => segment.type === "key_point")?.dimmed, false);
});

test("empty input returns no spans and no segments", () => {
  assert.deepEqual(annotateMessage(""), []);
  assert.deepEqual(annotateMessage("   \n\n"), []);
  assert.deepEqual(buildAnnotatedSegments("", []), []);
});
