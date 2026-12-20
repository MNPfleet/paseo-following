import { collapseWhitespace, stripFencedCode, stripInlineMarkdown, truncateWithEllipsis } from "./text";

export const MAX_SPEECH_CHARS = 600;
export const DEFAULT_SPEECH_VOICE = "en_US-lessac-high";

const VOICE_PREFERENCES = [
  DEFAULT_SPEECH_VOICE,
  "en_US-lessac-medium",
  "en_US-amy-medium",
  "en_US-hfc_female-medium",
];

export interface PiperVoice {
  id: string;
  path: string;
}

/** Plain text for speech: fenced code and markdown markers removed, whitespace collapsed. */
export function prepareSpeechText(text: string, max = MAX_SPEECH_CHARS): string {
  const plain = collapseWhitespace(stripInlineMarkdown(stripFencedCode(text)));
  return truncateWithEllipsis(plain, max);
}

export function voiceIdForModel(filePath: string): string {
  const base = filePath.split(/[\\/]/).pop() ?? filePath;
  return base.replace(/\.onnx$/i, "");
}

/** The preferred voice when installed, else a sensible English default. */
export function resolveSpeechVoice(
  voices: readonly PiperVoice[],
  preferred?: string | null,
): PiperVoice | null {
  if (voices.length === 0) return null;
  if (preferred) {
    const exact = voices.find((voice) => voice.id === preferred);
    if (exact) return exact;
  }
  for (const id of VOICE_PREFERENCES) {
    const preferredVoice = voices.find((voice) => voice.id === id);
    if (preferredVoice) return preferredVoice;
  }
  return voices.find((voice) => voice.id.startsWith("en_")) ?? voices[0];
}

/** Argument array only: piper reads the text on stdin and writes a WAV file. */
export function buildPiperArgs(
  modelPath: string,
  outputPath: string,
  lengthScale = 1,
): string[] {
  const args = ["--model", modelPath, "--output_file", outputPath];
  if (lengthScale !== 1) args.push("--length-scale", String(lengthScale));
  return args;
}
