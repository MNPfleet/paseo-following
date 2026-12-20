import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const CLIENT_DIR = path.join(process.cwd(), "client");
const COLOR = /(#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\()/;
const RAW_FONT_SIZE = /fontSize\s*:\s*\d/;

test("client components use theme text styles, never hardcoded colors or font sizes", () => {
  const files = readdirSync(CLIENT_DIR)
    .filter((file) => file.endsWith(".tsx"))
    .filter((file) => file !== "text-styles.tsx");
  assert.ok(files.length > 0);
  for (const file of files) {
    const content = readFileSync(path.join(CLIENT_DIR, file), "utf8");
    const lines = content.split("\n");
    lines.forEach((line, index) => {
      assert.equal(
        COLOR.test(line),
        false,
        `${file}:${index + 1} hardcodes a color: ${line.trim()}`,
      );
      assert.equal(
        RAW_FONT_SIZE.test(line),
        false,
        `${file}:${index + 1} hardcodes a fontSize: ${line.trim()}`,
      );
    });
  }
});
