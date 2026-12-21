import assert from "node:assert/strict";
import { test } from "node:test";
import {
  annotateCached,
  annotatedSegmentsCached,
  annotationCacheKey,
  annotationCacheSize,
  clearAnnotationCache,
  contentHash,
  segmentCacheSize,
  skimMessageCached,
} from "./annotation-cache";

test("the cache key depends on message id and content", () => {
  assert.equal(annotationCacheKey("m1", "hello"), annotationCacheKey("m1", "hello"));
  assert.notEqual(annotationCacheKey("m1", "hello"), annotationCacheKey("m1", "hello!"));
  assert.notEqual(annotationCacheKey("m1", "hello"), annotationCacheKey("m2", "hello"));
  assert.equal(contentHash("hello"), contentHash("hello"));
});

test("repeated annotation returns the cached array until cleared", () => {
  clearAnnotationCache();
  const first = annotateCached("m1", "This is important.");
  const second = annotateCached("m1", "This is important.");
  assert.equal(first, second);
  assert.equal(annotationCacheSize(), 1);
  const changed = annotateCached("m1", "This is important!");
  assert.notEqual(first, changed);
  assert.equal(annotationCacheSize(), 2);
  clearAnnotationCache();
  assert.equal(annotationCacheSize(), 0);
});

test("rendered segments are cached too and both caches are LRU-bounded", () => {
  clearAnnotationCache();
  const first = annotatedSegmentsCached("m1", "This is important.");
  const second = annotatedSegmentsCached("m1", "This is important.");
  assert.equal(first, second);
  assert.equal(segmentCacheSize(), 1);

  for (let index = 0; index < 205; index += 1) {
    annotateCached(`bulk-${index}`, `Important message ${index}.`);
  }
  assert.ok(annotationCacheSize() <= 200);
});

test("Skim structure+attention is cached by message id and content", () => {
  clearAnnotationCache();
  const first = skimMessageCached("m1", "# Heading\nCritical risk.");
  const second = skimMessageCached("m1", "# Heading\nCritical risk.");
  assert.equal(first, second);
  assert.notEqual(first, skimMessageCached("m1", "# Heading\nCritical risk!"));
});
