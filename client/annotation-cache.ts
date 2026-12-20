import { annotateMessage, type AnnotationSpan } from "./annotate-message";

const cache = new Map<string, AnnotationSpan[]>();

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

/** Annotates once per message id and content; the same array is reused on later renders. */
export function annotateCached(messageId: string, text: string): AnnotationSpan[] {
  const key = annotationCacheKey(messageId, text);
  const hit = cache.get(key);
  if (hit) return hit;
  const spans = annotateMessage(text);
  cache.set(key, spans);
  return spans;
}

export function annotationCacheSize(): number {
  return cache.size;
}

export function clearAnnotationCache(): void {
  cache.clear();
}
