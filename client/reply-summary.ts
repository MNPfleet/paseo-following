import { stripFencedCode, stripInlineMarkdown, truncateWithEllipsis } from "../shared/text";

export interface ReplySummary {
  headline: string;
  bullets: string[];
  /** Candidate lines beyond the two bullets shown. */
  moreCount: number;
}

const HEADLINE_MAX = 120;
const BULLET_MAX = 80;
const BULLET_COUNT = 2;

function trimPunctuation(text: string): string {
  return text.replace(/[.!?]+$/, "").trim();
}

function capText(text: string, max: number): string {
  return truncateWithEllipsis(trimPunctuation(text), max);
}

function stripListMarker(line: string): string {
  return line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").trim();
}

function isListLine(line: string): boolean {
  return /^\s*(?:[-*+]|\d+[.)])\s+/.test(line);
}

function isMeaningful(line: string): boolean {
  return /[\p{L}\p{N}]/u.test(line);
}

function firstSentence(text: string): string {
  const match = /^([\s\S]*?[.!?])(?:\s|$)/.exec(text);
  return (match?.[1] ?? text).trim();
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/**
 * Deterministic, client-side summary of one agent reply. Fenced code blocks are
 * dropped, inline markdown is unwrapped, and the headline is the first meaningful
 * sentence; bullets come from list lines and later sentences.
 */
export function summarizeReply(text: string): ReplySummary {
  const withoutCode = stripFencedCode(text);
  const lines = withoutCode
    .split("\n")
    .map((line) => stripInlineMarkdown(line))
    .filter((line) => line.length > 0);

  if (lines.length === 0) return { headline: "", bullets: [], moreCount: 0 };

  const headlineLine =
    lines.find((line) => !isListLine(line) && isMeaningful(line)) ??
    lines.find((line) => isMeaningful(line));
  if (!headlineLine) return { headline: "", bullets: [], moreCount: 0 };

  const headlineSource = isListLine(headlineLine)
    ? stripListMarker(headlineLine)
    : headlineLine;
  const headline = capText(firstSentence(headlineSource), HEADLINE_MAX);

  const candidates: string[] = [];
  lines.forEach((line) => {
    if (line === headlineLine) {
      const rest = headlineSource.slice(firstSentence(headlineSource).length).trim();
      if (rest) candidates.push(...sentences(rest));
      return;
    }
    if (isListLine(line)) {
      candidates.push(stripListMarker(line));
    } else {
      candidates.push(...sentences(line));
    }
  });

  const seen = new Set<string>([headline]);
  const unique = candidates
    .map((candidate) => candidate.trim())
    .filter((candidate) => {
      if (!candidate || seen.has(candidate)) return false;
      seen.add(candidate);
      return true;
    });
  const bullets = unique.slice(0, BULLET_COUNT).map((bullet) => capText(bullet, BULLET_MAX));
  return {
    headline,
    bullets,
    moreCount: Math.max(0, unique.length - bullets.length),
  };
}
