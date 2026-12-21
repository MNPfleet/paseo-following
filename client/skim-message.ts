import type { AnnotationSpan, AnnotationType } from "./annotate-message";
import { annotatePlainText } from "./annotate-message";

export type StructureKind = "heading" | "bullet" | "bold" | "code" | "prose";

export interface StructureSpan {
  start: number;
  end: number;
  kind: StructureKind;
}

export interface SkimSegment {
  start: number;
  end: number;
  text: string;
  structure: StructureKind;
  attention: AnnotationType | null;
  dimmed: boolean;
  bold: boolean;
}

export interface SkimMessage {
  text: string;
  structure: StructureSpan[];
  attention: AnnotationSpan[];
  segments: SkimSegment[];
}

const STRUCTURE_PRIORITY: Record<StructureKind, number> = {
  code: 5,
  heading: 4,
  bullet: 3,
  bold: 2,
  prose: 1,
};

function appendLine(raw: string, offset: number, structure: StructureSpan[]): string {
  const parts: string[] = [];
  let cursor = 0;

  const pushPlain = (value: string) => {
    if (value) parts.push(value);
  };
  const pushStyled = (value: string, kind: StructureKind) => {
    if (!value) return;
    const start = offset + parts.join("").length;
    parts.push(value);
    structure.push({ start, end: start + value.length, kind });
  };

  const pattern =
    /(\*\*([^*]+)\*\*)|(__([^_]+)__)|(`([^`]+)`)|(\[([^\]]+)\]\([^)]*\))|(\*([^*]+)\*)|(_([^_]+)_)/g;
  for (const match of raw.matchAll(pattern)) {
    const at = match.index ?? 0;
    pushPlain(raw.slice(cursor, at));
    if (match[2] !== undefined) pushStyled(match[2], "bold");
    else if (match[4] !== undefined) pushStyled(match[4], "bold");
    else if (match[6] !== undefined) pushStyled(match[6], "code");
    else if (match[8] !== undefined) pushPlain(match[8]);
    else if (match[10] !== undefined) pushPlain(match[10]);
    else if (match[12] !== undefined) pushPlain(match[12]);
    cursor = at + match[0].length;
  }
  pushPlain(raw.slice(cursor));
  return parts.join("");
}

/** Builds the displayed plain text and the markdown structure it came from. */
export function normalizeWithStructure(raw: string): {
  text: string;
  structure: StructureSpan[];
} {
  const lines = raw.split("\n");
  const structure: StructureSpan[] = [];
  const output: string[] = [];
  let inCode = false;

  lines.forEach((line, index) => {
    const offset = output.join("").length;
    let value = line.replace(/\s+$/, "");
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      return;
    } else if (inCode) {
      if (value) structure.push({ start: offset, end: offset + value.length, kind: "code" });
    } else {
      const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
      const bullet = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
      if (heading) {
        value = heading[1];
        if (value) structure.push({ start: offset, end: offset + value.length, kind: "heading" });
      } else if (bullet) {
        const marker = /^\d/.test(bullet[1]) ? `${bullet[1].replace(")", ".")} ` : "• ";
        const content = appendLine(bullet[2], offset + marker.length, structure);
        value = marker + content;
        structure.push({ start: offset, end: offset + value.length, kind: "bullet" });
      } else {
        value = appendLine(line, offset, structure);
      }
    }
    output.push(value);
    if (index < lines.length - 1) output.push("\n");
  });

  const text = output.join("").replace(/\n+$/, "");
  return {
    text,
    structure: structure.filter((span) => span.start < text.length),
  };
}

function lineRanges(text: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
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

function kindAt(structure: readonly StructureSpan[], index: number): StructureKind {
  let kind: StructureKind = "prose";
  for (const span of structure) {
    if (index >= span.start && index < span.end && STRUCTURE_PRIORITY[span.kind] > STRUCTURE_PRIORITY[kind]) {
      kind = span.kind;
    }
  }
  return kind;
}

function attentionAt(spans: readonly AnnotationSpan[], index: number): AnnotationType | null {
  return spans.find((span) => index >= span.start && index < span.end)?.type ?? null;
}

function buildSegments(
  text: string,
  structure: readonly StructureSpan[],
  attention: readonly AnnotationSpan[],
): SkimSegment[] {
  const lines = lineRanges(text);
  const attentionLines = new Set(
    attention.map(
      (span) => lines.findIndex((line) => span.start < line.end && span.end > line.start),
    ),
  );
  const boundaries = new Set<number>([0, text.length]);
  for (const line of lines) {
    boundaries.add(line.start);
    boundaries.add(line.end);
  }
  for (const span of [...structure, ...attention]) {
    boundaries.add(span.start);
    boundaries.add(span.end);
  }
  const points = [...boundaries].filter((point) => point >= 0 && point <= text.length).sort((a, b) => a - b);
  const segments: SkimSegment[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (end <= start) continue;
    const structureKind = kindAt(structure, start);
    const attentionType = attentionAt(attention, start);
    const lineIndex = lines.findIndex((line) => start >= line.start && start < line.end);
    const dimmed =
      attentionType === null && structureKind === "prose" && !attentionLines.has(lineIndex);
    const bold =
      structureKind === "bold" ||
      structure.some((span) => span.kind === "bold" && start >= span.start && start < span.end);
    const previous = segments[segments.length - 1];
    const next: SkimSegment = {
      start,
      end,
      text: text.slice(start, end),
      structure: structureKind,
      attention: attentionType,
      dimmed,
      bold,
    };
    if (
      previous &&
      previous.end === next.start &&
      previous.structure === next.structure &&
      previous.attention === next.attention &&
      previous.dimmed === next.dimmed &&
      previous.bold === next.bold
    ) {
      previous.end = next.end;
      previous.text += next.text;
    } else {
      segments.push(next);
    }
  }
  return segments;
}

/** Structure-first Skim: markdown structure plus attention spans over plain text. */
export function buildSkimMessage(raw: string): SkimMessage {
  const { text, structure } = normalizeWithStructure(raw);
  let masked = text;
  for (const span of structure) {
    if (span.kind !== "code") continue;
    masked =
      masked.slice(0, span.start) +
      masked.slice(span.start, span.end).replace(/[^\n]/g, " ") +
      masked.slice(span.end);
  }
  const attention = annotatePlainText(masked)
    .map((span) => ({ ...span, text: text.slice(span.start, span.end) }))
    .filter((span) => span.text.trim().length > 0);
  return { text, structure, attention, segments: buildSegments(text, structure, attention) };
}
