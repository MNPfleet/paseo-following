import assert from "node:assert/strict";
import { test } from "node:test";
import {
  annotationCacheKey,
  clearAnnotationCache,
  contentHash,
  skimCacheSize,
  skimMessageCached,
} from "./annotation-cache";

test("the cache key depends on message id and content", () => {
  assert.equal(annotationCacheKey("m1", "hello"), annotationCacheKey("m1", "hello"));
  assert.notEqual(annotationCacheKey("m1", "hello"), annotationCacheKey("m1", "hello!"));
  assert.notEqual(annotationCacheKey("m1", "hello"), annotationCacheKey("m2", "hello"));
  assert.equal(contentHash("hello"), contentHash("hello"));
});

test("Skim structure+attention is cached by message id and content", () => {
  clearAnnotationCache();
  const first = skimMessageCached("m1", "# Heading\nCritical risk.");
  const second = skimMessageCached("m1", "# Heading\nCritical risk.");
  assert.equal(first, second);
  assert.notEqual(first, skimMessageCached("m1", "# Heading\nCritical risk!"));
  assert.equal(skimCacheSize(), 2);
  clearAnnotationCache();
  assert.equal(skimCacheSize(), 0);
});
