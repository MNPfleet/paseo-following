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
  const withoutCode = text.replace(/```[\s\S]*?(?:```|$)/g, " ");
  const plain = withoutCode
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/~~([^~]*)~~/g, "$1")
    .replace(/\*\*([^*]*)\*\*/g, "$1")
    .replace(/__([^_]*)__/g, "$1")
    .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$)/g, "$1$2")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  return `${plain.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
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
export function buildPiperArgs(modelPath: string, outputPath: string): string[] {
  return ["--model", modelPath, "--output_file", outputPath];
}
