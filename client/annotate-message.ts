import { stripFencedCode, stripInlineMarkdown } from "../shared/text";

export type AnnotationType = "key_point" | "decision" | "question";

export interface AnnotationSpan {
  type: AnnotationType;
  start: number;
  end: number;
  text: string;
  importance: number;
}

const PRIORITY: Record<AnnotationType, number> = {
  key_point: 3,
  decision: 2,
  question: 1,
};

const QUESTION_ASKS = ["want me to", "should i", "shall i"];
const DECISION_TRIGGERS = [
  "recommend",
  "should",
  "will",
  "decided",
  "choose instead",
  "i'll do",
  "let's",
  "proposed",
];
const KEY_TRIGGERS = [
  "fail",
  "exception",
  "missing",
  "timeout",
  "unreachable",
  "critical",
  "blocked",
  "error",
  "warning",
  "risk",
  "needs",
  "must",
  "never",
  "important",
  "the problem is",
];

const MAX_SPANS = 3;
const MAX_SPAN_CHARS = 60;

interface Range {
  start: number;
  end: number;
}

function trimRange(text: string, range: Range): Range {
  let { start, end } = range;
  while (start < end && /\s/.test(text[start])) start += 1;
  while (end > start && /\s/.test(text[end - 1])) end -= 1;
  return { start, end };
}

/** The exact plain text the Skim view displays. */
export function normalizeAnnotationText(text: string): string {
  return stripFencedCode(text)
    .split("\n")
    .map((line) => stripInlineMarkdown(line).replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function lineRanges(text: string): Range[] {
  const ranges: Range[] = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\n") {
      ranges.push({ start, end: index });
      start = index + 1;
    }
  }
  ranges.push({ start, end: text.length });
  return ranges;
}

/** Sentences inside one line, with exact offsets. */
function sentenceRanges(text: string, line: Range): Range[] {
  const ranges: Range[] = [];
  let cursor = line.start;
  while (cursor < line.end) {
    while (cursor < line.end && /\s/.test(text[cursor])) cursor += 1;
    if (cursor >= line.end) break;
    const slice = text.slice(cursor, line.end);
    const boundary = /[.!?]+(?=\s|$)/.exec(slice);
    const end = boundary ? cursor + boundary.index + boundary[0].length : line.end;
    ranges.push({ start: cursor, end });
    cursor = end;
  }
  return ranges;
}

/** Clauses split on punctuation, dashes, and connector words. */
function clauseRanges(text: string, sentence: Range): Range[] {
  const slice = text.slice(sentence.start, sentence.end);
  const separator = /[,;:]|\s[-–—]\s|\b(?:and|but|because|which|so|while)\b/gi;
  const ranges: Range[] = [];
  let start = 0;
  for (const match of slice.matchAll(separator)) {
    const at = match.index ?? 0;
    const connector = /^[a-z]/i.test(match[0]);
    const end = start + (at - start);
    if (end > start) ranges.push(trimRange(text, { start: sentence.start + start, end: sentence.start + end }));
    start = connector ? at : at + match[0].length;
  }
  ranges.push(trimRange(text, { start: sentence.start + start, end: sentence.end }));
  return ranges.filter((range) => range.end > range.start);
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

function triggerFor(type: AnnotationType, sentence: string): number {
  if (type === "decision") return findPhrase(sentence, DECISION_TRIGGERS);
  if (type === "question") {
    const question = sentence.lastIndexOf("?");
    if (question >= 0) return question;
    return findPhrase(sentence, QUESTION_ASKS);
  }
  return findPhrase(sentence, KEY_TRIGGERS);
}

function clampSpan(text: string, clause: Range, trigger: number): Range {
  const trimmed = trimRange(text, clause);
  if (trimmed.end - trimmed.start <= MAX_SPAN_CHARS) return trimmed;
  let start = Math.max(trimmed.start, trigger - Math.floor(MAX_SPAN_CHARS / 2));
  let end = Math.min(trimmed.end, start + MAX_SPAN_CHARS);
  if (end === trimmed.end) start = Math.max(trimmed.start, end - MAX_SPAN_CHARS);
  while (start > trimmed.start && !/\s/.test(text[start - 1])) start -= 1;
  while (end < trimmed.end && !/\s/.test(text[end])) end += 1;
  if (end - start > MAX_SPAN_CHARS) {
    end = start + MAX_SPAN_CHARS;
    while (end > start && !/\s/.test(text[end])) end -= 1;
  }
  return trimRange(text, { start, end });
}

function spansOverlap(a: Range, b: Range): boolean {
  return a.start < b.end && b.start < a.end;
}

function valid(text: string, span: AnnotationSpan): boolean {
  return (
    span.start >= 0 &&
    span.end <= text.length &&
    span.start < span.end &&
    !span.text.includes("\n") &&
    text.slice(span.start, span.end) === span.text
  );
}

/**
 * Deterministic clause-level highlighter over normalized plain text. It only
 * returns exact substrings of the displayed text and an empty list when nothing
 * stands out.
 */
export function annotateMessage(raw: string): AnnotationSpan[] {
  return annotatePlainText(normalizeAnnotationText(raw));
}

/** Attention spans over already-normalized plain text (offsets are exact). */
export function annotatePlainText(text: string): AnnotationSpan[] {
  if (!text.trim()) return [];
  const candidates: AnnotationSpan[] = [];

  for (const line of lineRanges(text)) {
    sentenceRanges(text, line).forEach((sentence, index) => {
      const value = text.slice(sentence.start, sentence.end);
      if (!value.trim()) return;
      const types: AnnotationType[] = [];
      if (containsAny(value, DECISION_TRIGGERS)) types.push("decision");
      if (value.trimEnd().endsWith("?") || containsAny(value, QUESTION_ASKS)) types.push("question");
      if (containsAny(value, KEY_TRIGGERS)) types.push("key_point");

      for (const type of types) {
        const trigger = triggerFor(type, value);
        if (trigger < 0) continue;
        const absoluteTrigger = sentence.start + trigger;
        const clause =
          clauseRanges(text, sentence).find(
            (range) => absoluteTrigger >= range.start && absoluteTrigger < range.end,
          ) ?? sentence;
        const range = clampSpan(text, clause, absoluteTrigger);
        if (range.end <= range.start) continue;
        candidates.push({
          type,
          start: range.start,
          end: range.end,
          text: text.slice(range.start, range.end),
          importance: type === "decision" ? 1 : type === "question" ? 0.9 : 0.8,
        });
      }
    });
  }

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

  accepted.sort((a, b) => a.start - b.start);
  const merged: AnnotationSpan[] = [];
  for (const span of accepted) {
    const previous = merged[merged.length - 1];
    if (
      previous &&
      previous.type === span.type &&
      span.start <= previous.end + 1 &&
      !text.slice(previous.end, span.start).includes("\n")
    ) {
      previous.end = Math.max(previous.end, span.end);
      previous.text = text.slice(previous.start, previous.end);
    } else {
      merged.push({ ...span });
    }
  }
  return merged.slice(0, MAX_SPANS);
}

export interface AnnotatedSegment {
  start: number;
  end: number;
  text: string;
  type: AnnotationType | null;
  dimmed: boolean;
}

/** Splits normalized text into highlighted and dimmed pieces for Skim. */
export function buildAnnotatedSegments(
  text: string,
  spans: readonly AnnotationSpan[],
): AnnotatedSegment[] {
  const validSpans = spans.filter((span) => valid(text, span)).sort((a, b) => a.start - b.start);
  const segments: AnnotatedSegment[] = [];

  for (const line of lineRanges(text)) {
    const lineSpans = validSpans.filter((span) => span.start < line.end && span.end > line.start);
    const lineHasHighlight = lineSpans.length > 0;
    const push = (from: number, to: number, type: AnnotationType | null, dimmed: boolean) => {
      if (to <= from) return;
      segments.push({ start: from, end: to, text: text.slice(from, to), type, dimmed });
    };
    let cursor = line.start;
    for (const span of lineSpans) {
      push(cursor, span.start, null, !lineHasHighlight);
      push(span.start, span.end, span.type, false);
      cursor = span.end;
    }
    push(cursor, line.end, null, !lineHasHighlight);
    if (line.end < text.length) push(line.end, line.end + 1, null, true);
  }
  return segments;
}
