export type AnnotationType = "key_point" | "decision" | "question";

export interface AnnotationSpan {
  type: AnnotationType;
  start: number;
  end: number;
  text: string;
  importance: number;
}

const PRIORITY: Record<AnnotationType, number> = {
  decision: 3,
  question: 2,
  key_point: 1,
};

const QUESTION_ASKS = ["want me to", "should i", "shall i", "do you want", "approve?"];
const DECISION_PHRASES = [
  "i recommend",
  "i'd go with",
  "we should",
  "let's",
  "decided",
  "i'll do",
  "proposed",
  "approve",
];
const KEY_POINT_PHRASES = [
  "important",
  "risk",
  "warning",
  "must",
  "never",
  "critical",
  "the problem is",
  "because",
  "blocked",
];

const MAX_SPANS = 6;
const LONG_SENTENCE = 200;
const WINDOW_RADIUS = 80;

interface Range {
  start: number;
  end: number;
}

interface Sentence {
  start: number;
  end: number;
}

interface Candidate extends AnnotationSpan {}

function codeRanges(text: string): Range[] {
  const ranges: Range[] = [];
  for (const match of text.matchAll(/```[\s\S]*?(?:```|$)/g)) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }
  return ranges;
}

function trimRange(text: string, range: Range): Range {
  let { start, end } = range;
  while (start < end && /\s/.test(text[start])) start += 1;
  while (end > start && /\s/.test(text[end - 1])) end -= 1;
  return { start, end };
}

/** Splits a sentence around fenced code, keeping only the prose outside it. */
function outsideCode(text: string, sentence: Range, code: readonly Range[]): Range[] {
  let pieces: Range[] = [sentence];
  for (const block of code) {
    const next: Range[] = [];
    for (const piece of pieces) {
      if (block.end <= piece.start || block.start >= piece.end) {
        next.push(piece);
        continue;
      }
      if (block.start > piece.start) next.push({ start: piece.start, end: block.start });
      if (block.end < piece.end) next.push({ start: block.end, end: piece.end });
    }
    pieces = next;
  }
  return pieces.map((piece) => trimRange(text, piece)).filter((piece) => piece.end > piece.start);
}

function sentenceRanges(text: string): Range[] {
  const sentences: Sentence[] = [];
  const boundary = /[.!?]+(?=\s|$)/g;
  let cursor = 0;
  while (cursor < text.length) {
    while (cursor < text.length && /\s/.test(text[cursor])) cursor += 1;
    if (cursor >= text.length) break;
    boundary.lastIndex = cursor;
    const match = boundary.exec(text);
    const end = match ? match.index + match[0].length : text.length;
    sentences.push({ start: cursor, end });
    cursor = end;
  }
  return sentences;
}

function containsAny(text: string, phrases: readonly string[]): boolean {
  const lower = text.toLowerCase();
  return phrases.some((phrase) => lower.includes(phrase));
}

function findPhrase(text: string, phrases: readonly string[]): number {
  const lower = text.toLowerCase();
  let best = -1;
  for (const phrase of phrases) {
    const index = lower.indexOf(phrase);
    if (index >= 0 && (best < 0 || index < best)) best = index;
  }
  return best;
}

function wordBoundaryStart(text: string, start: number): number {
  let index = start;
  while (index > 0 && !/\s/.test(text[index - 1])) index -= 1;
  return index;
}

function wordBoundaryEnd(text: string, end: number): number {
  let index = end;
  while (index < text.length && !/\s/.test(text[index])) index += 1;
  return index;
}

/** Long sentences highlight a window around the trigger instead of the whole paragraph. */
function focusedRange(text: string, sentence: Range, type: AnnotationType): Range {
  if (sentence.end - sentence.start <= LONG_SENTENCE) return sentence;
  const phrases =
    type === "decision"
      ? DECISION_PHRASES
      : type === "question"
        ? QUESTION_ASKS
        : KEY_POINT_PHRASES;
  const local = text.slice(sentence.start, sentence.end);
  const trigger = findPhrase(local, phrases);
  if (trigger < 0) return sentence;
  const start = wordBoundaryStart(local, Math.max(0, trigger - WINDOW_RADIUS));
  const end = wordBoundaryEnd(local, Math.min(local.length, trigger + WINDOW_RADIUS));
  return trimRange(text, { start: sentence.start + start, end: sentence.start + end });
}

function spansOverlap(a: Range, b: Range): boolean {
  return a.start < b.end && b.start < a.end;
}

function valid(text: string, span: AnnotationSpan): boolean {
  return (
    span.start >= 0 &&
    span.end <= text.length &&
    span.start < span.end &&
    text.slice(span.start, span.end) === span.text
  );
}

/**
 * Deterministic semantic highlighter over the original message. It only ever
 * returns exact substrings of `text`, and an empty list when nothing stands out.
 */
export function annotateMessage(text: string): AnnotationSpan[] {
  if (!text.trim()) return [];
  const code = codeRanges(text);
  const candidates: Candidate[] = [];

  sentenceRanges(text).forEach((sentence, index) => {
    for (const prose of outsideCode(text, sentence, code)) {
      const value = text.slice(prose.start, prose.end);
      if (!value.trim()) continue;
      const lower = value.toLowerCase();
      const matched: AnnotationType[] = [];
      if (containsAny(lower, DECISION_PHRASES)) matched.push("decision");
      if (lower.trimEnd().endsWith("?") || containsAny(lower, QUESTION_ASKS)) {
        matched.push("question");
      }
      if (index === 0 || containsAny(lower, KEY_POINT_PHRASES)) matched.push("key_point");

      for (const type of matched) {
        const range = focusedRange(text, prose, type);
        candidates.push({
          type,
          start: range.start,
          end: range.end,
          text: text.slice(range.start, range.end),
          importance:
            type === "decision" ? 1 : type === "question" ? 0.9 : index === 0 ? 0.7 : 0.8,
        });
      }
    }
  });

  const accepted: AnnotationSpan[] = [];
  candidates
    .filter((candidate) => valid(text, candidate))
    .sort(
      (a, b) =>
        PRIORITY[b.type] - PRIORITY[a.type] ||
        b.importance - a.importance ||
        a.end - a.start - (b.end - b.start),
    )
    .forEach((candidate) => {
      if (accepted.some((span) => spansOverlap(span, candidate))) return;
      accepted.push(candidate);
    });

  return accepted.sort((a, b) => a.start - b.start).slice(0, MAX_SPANS);
}

export interface AnnotatedSegment {
  start: number;
  end: number;
  text: string;
  type: AnnotationType | null;
  dimmed: boolean;
}

function paragraphRanges(text: string): Range[] {
  const ranges: Range[] = [];
  const separator = /\n\s*\n/g;
  let start = 0;
  for (const match of text.matchAll(separator)) {
    ranges.push({ start, end: match.index });
    start = match.index + match[0].length;
  }
  ranges.push({ start, end: text.length });
  return ranges;
}

/** Splits the original text into highlighted and dimmed pieces for Skim. */
export function buildAnnotatedSegments(
  text: string,
  spans: readonly AnnotationSpan[],
): AnnotatedSegment[] {
  const validSpans = spans.filter((span) => valid(text, span)).sort((a, b) => a.start - b.start);
  const paragraphs = paragraphRanges(text);
  const highlightedParagraphs = paragraphs.filter((paragraph) =>
    validSpans.some((span) => spansOverlap(paragraph, span)),
  );
  const segments: AnnotatedSegment[] = [];

  const pushGap = (start: number, end: number) => {
    if (end <= start) return;
    let cursor = start;
    const push = (from: number, to: number, dimmed: boolean) => {
      if (to <= from) return;
      segments.push({
        start: from,
        end: to,
        text: text.slice(from, to),
        type: null,
        dimmed,
      });
    };
    for (const paragraph of paragraphs) {
      if (paragraph.end <= cursor) continue;
      if (paragraph.start >= end) break;
      if (paragraph.start > cursor) push(cursor, Math.min(paragraph.start, end), true);
      const overlapStart = Math.max(cursor, paragraph.start);
      const overlapEnd = Math.min(end, paragraph.end);
      if (overlapEnd > overlapStart) {
        const dimmed = !highlightedParagraphs.some(
          (highlighted) => highlighted.start === paragraph.start,
        );
        push(overlapStart, overlapEnd, dimmed);
        cursor = overlapEnd;
      }
      if (cursor >= end) break;
    }
    push(cursor, end, true);
  };

  let cursor = 0;
  for (const span of validSpans) {
    pushGap(cursor, span.start);
    segments.push({
      start: span.start,
      end: span.end,
      text: span.text,
      type: span.type,
      dimmed: false,
    });
    cursor = span.end;
  }
  pushGap(cursor, text.length);
  return segments.filter((segment) => segment.text.length > 0);
}
