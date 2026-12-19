export interface ReplySummary {
  headline: string;
  bullets: string[];
  /** Candidate lines beyond the two bullets shown. */
  moreCount: number;
}

export interface SummaryLimits {
  headline?: number;
  bullet?: number;
  bullets?: number;
}

const DEFAULT_LIMITS: Required<SummaryLimits> = {
  headline: 120,
  bullet: 80,
  bullets: 2,
};

function trimPunctuation(text: string): string {
  return text.replace(/[.!?]+$/, "").trim();
}

function capText(text: string, max: number): string {
  const trimmed = trimPunctuation(text);
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function stripMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/~~([^~]*)~~/g, "$1")
    .replace(/\*\*([^*]*)\*\*/g, "$1")
    .replace(/__([^_]*)__/g, "$1")
    .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$)/g, "$1$2")
    .replace(/^\s*>\s?/, "")
    .replace(/^\s*#{1,6}\s+/, "")
    .trim();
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
export function summarizeReply(text: string, limits: SummaryLimits = {}): ReplySummary {
  const max = { ...DEFAULT_LIMITS, ...limits };
  const withoutCode = text.replace(/```[\s\S]*?(?:```|$)/g, "");
  const lines = withoutCode
    .split("\n")
    .map((line) => stripMarkdown(line))
    .filter((line) => line.length > 0);

  if (lines.length === 0) return { headline: "", bullets: [], moreCount: 0 };

  const headlineLine =
    lines.find((line) => !isListLine(line) && isMeaningful(line)) ??
    lines.find((line) => isMeaningful(line));
  if (!headlineLine) return { headline: "", bullets: [], moreCount: 0 };

  const headlineSource = isListLine(headlineLine)
    ? stripListMarker(headlineLine)
    : headlineLine;
  const headline = capText(firstSentence(headlineSource), max.headline);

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
  const bullets = unique.slice(0, max.bullets).map((bullet) => capText(bullet, max.bullet));
  return {
    headline,
    bullets,
    moreCount: Math.max(0, unique.length - bullets.length),
  };
}
