import assert from "node:assert/strict";
import { test } from "node:test";
import { annotateMessage, buildAnnotatedSegments } from "./annotate-message";

test("spans are exact offsets into the original text and never overlap", () => {
  const text = "This is important: keep the API stable. Want me to add a test? I recommend we ship it.";
  const spans = annotateMessage(text);
  assert.ok(spans.length > 0);
  for (const span of spans) {
    assert.equal(text.slice(span.start, span.end), span.text);
  }
  for (let i = 1; i < spans.length; i += 1) {
    assert.ok(spans[i - 1].end <= spans[i].start);
  }
});

test("priority resolves a sentence that matches several rules", () => {
  const text = "I recommend we approve? Let's do it.";
  const spans = annotateMessage(text);
  assert.equal(spans[0].type, "decision");
});

test("fenced code blocks are skipped", () => {
  const text = "```ts\nconst risk = 1;\n```\nPlain explanation.";
  const spans = annotateMessage(text);
  assert.equal(spans.some((span) => span.text.includes("const risk")), false);
  assert.ok(spans.every((span) => !span.text.includes("```")));
});

test("at most six spans are kept", () => {
  const text = Array.from({ length: 12 }, (_, index) => `Risk number ${index} matters.`).join(" ");
  assert.equal(annotateMessage(text).length, 6);
});

test("empty or highlight-free input returns no spans", () => {
  assert.deepEqual(annotateMessage(""), []);
  assert.deepEqual(annotateMessage("   \n\n"), []);
  assert.equal(annotateMessage("Just a plain neutral line").length, 1); // first sentence is a key point
});

test("a paragraph with a highlight is not dimmed, but a plain paragraph is", () => {
  const text = "This is important.\n\nPlain middle paragraph.\n\nContext sentence. Another warning.";
  const spans = annotateMessage(text);
  const segments = buildAnnotatedSegments(text, spans);
  const plain = segments.find((segment) => segment.text.includes("Plain middle"));
  assert.ok(plain);
  assert.equal(plain.dimmed, true);
  const context = segments.find((segment) => segment.text.includes("Context sentence"));
  assert.ok(context);
  assert.equal(context.dimmed, false);
  const highlighted = segments.find((segment) => segment.type === "key_point");
  assert.ok(highlighted);
  assert.equal(highlighted.dimmed, false);
  assert.equal(segments.map((segment) => segment.text).join(""), text);
});
