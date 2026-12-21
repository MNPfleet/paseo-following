import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSkimMessage, normalizeWithStructure } from "./skim-message";

test("structure classifies headings, bullets, bold, prose, and code", () => {
  const raw = "# Heading\n- bullet with **bold**\n1. numbered\nplain prose\n```ts\nconst x = 1;\n```";
  const { text, structure } = normalizeWithStructure(raw);
  assert.equal(text, "Heading\n• bullet with bold\n1. numbered\nplain prose\nconst x = 1;");
  const kinds = new Set(structure.map((span) => span.kind));
  assert.equal(kinds.has("heading"), true);
  assert.equal(kinds.has("bullet"), true);
  assert.equal(kinds.has("bold"), true);
  assert.equal(kinds.has("code"), true);
  assert.equal(text.includes("```"), false);
  assert.equal(text.includes("**"), false);
});

test("every segment and attention span has valid offsets into the displayed text", () => {
  const raw = "# Plan\n- **Critical**: the deploy failed, so retry.\nPlain context.";
  const skim = buildSkimMessage(raw);
  for (const segment of skim.segments) {
    assert.equal(skim.text.slice(segment.start, segment.end), segment.text);
  }
  for (const span of skim.attention) {
    assert.equal(skim.text.slice(span.start, span.end), span.text);
  }
  assert.equal(skim.segments.map((segment) => segment.text).join(""), skim.text);
});

test("attention is found in unflagged risk, decision, and question prose", () => {
  const skim = buildSkimMessage("The build might fail.\nWe should retry.\nWant me to?");
  const types = new Set(skim.attention.map((span) => span.type));
  assert.equal(types.has("key_point"), true);
  assert.equal(types.has("decision"), true);
  assert.equal(types.has("question"), true);
});

test("the shortest trigger clause is chosen and capped", () => {
  const raw = `The build is green, but the deploy failed because the token ${"expired ".repeat(20)}.`;
  const [span] = buildSkimMessage(raw).attention;
  assert.ok(span);
  assert.match(span.text, /deploy failed/);
  assert.doesNotMatch(span.text, /build is green/);
  assert.ok(span.text.length <= 60);
});

test("no attention span crosses a line", () => {
  const skim = buildSkimMessage("Critical risk one\nCritical risk two");
  assert.ok(skim.attention.length > 0);
  for (const span of skim.attention) assert.equal(span.text.includes("\n"), false);
});

test("attention spans merge when adjacent, respect priority, and cap at three", () => {
  const merged = buildSkimMessage("Risk one. Risk two.").attention;
  assert.equal(merged.length, 1);
  assert.match(merged[0].text, /Risk one\. Risk two\./);

  const priority = buildSkimMessage("I recommend we approve?").attention;
  assert.equal(priority[0].type, "decision");

  const capped = buildSkimMessage(
    "A critical failure.\nWe should retry.\nWant me to?\nAnother risk.",
  ).attention;
  assert.ok(capped.length <= 3);
});

test("only pure prose is dimmed, and a highlighted line stays fully opaque", () => {
  const raw = "# Heading\nPlain context.\nContext sentence. This is critical.";
  const skim = buildSkimMessage(raw);
  const heading = skim.segments.find((segment) => segment.text.includes("Heading"));
  assert.ok(heading);
  assert.equal(heading.dimmed, false);
  const plain = skim.segments.find((segment) => segment.text.includes("Plain context"));
  assert.ok(plain);
  assert.equal(plain.dimmed, true);
  const context = skim.segments.find((segment) => segment.text.includes("Context sentence"));
  assert.ok(context);
  assert.equal(context.dimmed, false);
});

test("code blocks are structure, not attention text", () => {
  const skim = buildSkimMessage("```\nfail critical error\n```");
  assert.equal(skim.attention.length, 0);
  assert.equal(skim.structure.some((span) => span.kind === "code"), true);
});

test("empty input produces no structure or attention", () => {
  const skim = buildSkimMessage("");
  assert.equal(skim.text, "");
  assert.deepEqual(skim.attention, []);
  assert.deepEqual(skim.segments, []);
});
