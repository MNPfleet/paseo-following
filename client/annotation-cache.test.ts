import assert from "node:assert/strict";
import { test } from "node:test";
import {
  annotateCached,
  annotationCacheKey,
  annotationCacheSize,
  clearAnnotationCache,
  contentHash,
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
