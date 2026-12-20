import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

test("the footer Modal is mounted only behind the open-sheet condition", () => {
  const source = readFileSync(path.join(process.cwd(), "client", "chat-footer-followed.tsx"), "utf8");
  assert.match(source, /\{shouldMountSheet\(sheetMode\) \? \(\s*<Modal/);
  assert.equal((source.match(/<Modal(?=[\s>])/g) ?? []).length, 1);
  assert.doesNotMatch(source, /<Modal\s+open=\{true\}/);
});
