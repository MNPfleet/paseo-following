import { spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildPiperArgs, voiceIdForModel, type PiperVoice } from "../shared/speech";

export const PIPER_BIN = process.env.PIPER_BIN ?? "piper";

/** Env override first, then the usual per-user voice locations (missing dirs are skipped). */
export function defaultPiperVoiceDirs(homeDir: string = os.homedir()): string[] {
  return [
    process.env.PIPER_VOICES_DIR,
    path.join(homeDir, ".piper-voices"),
    path.join(homeDir, ".local", "share", "piper", "voices"),
  ].filter((directory): directory is string => Boolean(directory));
}

export const PIPER_VOICE_DIRS = defaultPiperVoiceDirs();

async function walkVoices(directory: string, depth = 0): Promise<string[]> {
  if (depth > 4) return [];
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walkVoices(entryPath, depth + 1)));
    else if (entry.isFile() && entry.name.endsWith(".onnx")) files.push(entryPath);
  }
  return files;
}

/** Every installed piper model, deduplicated by voice id (first directory wins). */
export async function listPiperVoices(
  directories: readonly string[] = PIPER_VOICE_DIRS,
): Promise<PiperVoice[]> {
  const byId = new Map<string, PiperVoice>();
  for (const directory of directories) {
    for (const modelPath of await walkVoices(directory)) {
      const id = voiceIdForModel(modelPath);
      if (!byId.has(id)) byId.set(id, { id, path: modelPath });
    }
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export interface RenderSpeechOptions {
  timeoutMs?: number;
  piperBin?: string;
  lengthScale?: number;
}

function runPiper(
  text: string,
  modelPath: string,
  outputPath: string,
  piperBin: string,
  timeoutMs: number,
  lengthScale: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(piperBin, buildPiperArgs(modelPath, outputPath, lengthScale), {
      stdio: ["pipe", "ignore", "pipe"],
    });
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      finish(new Error(`piper timed out after ${timeoutMs}ms`));
      child.kill("SIGKILL");
    }, timeoutMs);

    function finish(error: Error | null) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve();
    }

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => finish(error));
    child.on("close", (code) => {
      if (code === 0) finish(null);
      else {
        const detail = stderr.trim();
        finish(new Error(`piper exited with code ${code}${detail ? `: ${detail}` : ""}`));
      }
    });
    // The child can exit before consuming stdin; do not turn that into an unhandled error.
    child.stdin.on("error", () => {});
    child.stdin.end(text);
  });
}

/** Runs piper with an argument array and the text on stdin; returns a complete WAV file. */
export async function renderSpeechWav(
  text: string,
  modelPath: string,
  options: RenderSpeechOptions = {},
): Promise<Buffer> {
  const directory = await mkdtemp(path.join(os.tmpdir(), "paseo-following-speech-"));
  const outputPath = path.join(directory, "speech.wav");
  try {
    await runPiper(
      text,
      modelPath,
      outputPath,
      options.piperBin ?? PIPER_BIN,
      options.timeoutMs ?? 20_000,
      options.lengthScale ?? 1,
    );
    return await readFile(outputPath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
