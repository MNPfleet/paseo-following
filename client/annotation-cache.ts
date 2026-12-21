import { buildSkimMessage, type SkimMessage } from "./skim-message";

const MAX_CACHE_ENTRIES = 200;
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

/** Structure-first Skim, cached by message id and content hash with an LRU bound. */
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

export function clearAnnotationCache(): void {
  skim.clear();
}
