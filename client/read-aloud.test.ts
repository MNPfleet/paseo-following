import assert from "node:assert/strict";
import { test } from "node:test";
import {
  pressReadAloud,
  readAloudFinished,
  readAloudLabel,
  readAloudLoaded,
  type ReadAloudState,
} from "./read-aloud";

test("read-aloud goes idle -> loading -> speaking -> idle", () => {
  let state: ReadAloudState = "idle";
  assert.equal(readAloudLabel(state), "Read aloud");
  state = pressReadAloud(state);
  assert.equal(state, "loading");
  assert.equal(readAloudLabel(state), "Preparing speech…");
  state = readAloudLoaded(state);
  assert.equal(state, "speaking");
  assert.equal(readAloudLabel(state), "Speaking…");
  state = readAloudFinished(state);
  assert.equal(state, "idle");
});

test("there is no fake stop: pressing while loading or speaking is a no-op", () => {
  assert.equal(pressReadAloud("loading"), "loading");
  assert.equal(pressReadAloud("speaking"), "speaking");
  assert.equal(readAloudFinished("loading"), "idle");
});
