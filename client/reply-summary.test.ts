import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeReply } from "./reply-summary";

test("strips markdown and unwraps links", () => {
  const summary = summarizeReply("# **Hello** [world](https://example.com) `code`");
  assert.equal(summary.headline, "Hello world code");
});

test("removes fenced code blocks", () => {
  const summary = summarizeReply("Here is the fix.\n```ts\nconst x = 1;\n```\nIt works.");
  assert.equal(summary.headline, "Here is the fix");
  assert.deepEqual(summary.bullets, ["It works"]);
});

test("uses the first meaningful sentence as the headline", () => {
  const summary = summarizeReply("First sentence. Second sentence is longer.");
  assert.equal(summary.headline, "First sentence");
  assert.deepEqual(summary.bullets, ["Second sentence is longer"]);
});

test("extracts list lines and later sentences as bullets", () => {
  const summary = summarizeReply(
    "Summary here.\n- one\n* two\n3. three\nA follow-up sentence.",
  );
  assert.equal(summary.headline, "Summary here");
  assert.deepEqual(summary.bullets, ["one", "two"]);
  assert.equal(summary.moreCount, 2);
});

test("caps the headline and bullets", () => {
  const long = "word ".repeat(100).trim();
  const summary = summarizeReply(`${long}.\n- ${long} one\n- ${long} two\n- ${long} three`);
  assert.ok(summary.headline.length <= 120);
  assert.ok(summary.headline.endsWith("…"));
  assert.equal(summary.bullets.length, 2);
  for (const bullet of summary.bullets) {
    assert.ok(bullet.length <= 80);
    assert.ok(bullet.endsWith("…"));
  }
});

test("handles empty, very long, and code-only messages", () => {
  assert.deepEqual(summarizeReply(""), { headline: "", bullets: [], moreCount: 0 });
  assert.deepEqual(summarizeReply("   \n\n"), { headline: "", bullets: [], moreCount: 0 });
  assert.deepEqual(summarizeReply("```js\nconsole.log('only code');\n```"), {
    headline: "",
    bullets: [],
    moreCount: 0,
  });

  const many = Array.from({ length: 50 }, (_, index) => `- bullet ${index}`).join("\n");
  const summary = summarizeReply(many);
  assert.equal(summary.bullets.length, 2);
  assert.equal(summary.moreCount, 47);
});
