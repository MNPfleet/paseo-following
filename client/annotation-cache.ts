import {
  annotateMessage,
  buildAnnotatedSegments,
  normalizeAnnotationText,
  type AnnotatedSegment,
  type AnnotationSpan,
} from "./annotate-message";
import { buildSkimMessage, type SkimMessage } from "./skim-message";

const MAX_CACHE_ENTRIES = 200;
const spans = new Map<string, AnnotationSpan[]>();
const segments = new Map<string, AnnotatedSegment[]>();
const skim = new Map<string, SkimMessage>();

export function contentHash(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function annotationCacheKey(messageId: string, text: string): string {
  return `${messageId}:${contentHash(text)}`;
}

function get<T>(cache: Map<string, T>, key: string): T | undefined {
  const value = cache.get(key);
  if (value !== undefined) {
    cache.delete(key);
    cache.set(key, value);
  }
  return value;
}

function set<T>(cache: Map<string, T>, key: string, value: T): void {
  cache.set(key, value);
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** Annotates once per message id and content; the same array is reused on later renders. */
export function annotateCached(messageId: string, text: string): AnnotationSpan[] {
  const key = annotationCacheKey(messageId, text);
  const hit = get(spans, key);
  if (hit) return hit;
  const result = annotateMessage(normalizeAnnotationText(text));
  set(spans, key, result);
  return result;
}

/** Builds and caches the rendered segments too, so Skim<->Full repaints do no annotation work. */
export function annotatedSegmentsCached(
  messageId: string,
  text: string,
): AnnotatedSegment[] {
  const key = annotationCacheKey(messageId, text);
  const hit = get(segments, key);
  if (hit) return hit;
  const shown = normalizeAnnotationText(text);
  const result = buildAnnotatedSegments(shown, annotateCached(messageId, text));
  set(segments, key, result);
  return result;
}

export function annotationCacheSize(): number {
  return spans.size;
}

export function segmentCacheSize(): number {
  return segments.size;
}

export function clearAnnotationCache(): void {
  spans.clear();
  segments.clear();
  skim.clear();
}

/** Structure-first Skim, cached by message id and content hash with the same LRU. */
export function skimMessageCached(messageId: string, text: string): SkimMessage {
  const key = annotationCacheKey(messageId, text);
  const hit = get(skim, key);
  if (hit) return hit;
  const result = buildSkimMessage(text);
  set(skim, key, result);
  return result;
}

export function skimCacheSize(): number {
  return skim.size;
}
