import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPiperArgs,
  DEFAULT_SPEECH_VOICE,
  MAX_SPEECH_CHARS,
  prepareSpeechText,
  resolveSpeechVoice,
  voiceIdForModel,
  type PiperVoice,
} from "./speech";

const voices: PiperVoice[] = [
  { id: "en_GB-alan-medium", path: "/voices/en_GB-alan-medium.onnx" },
  { id: "en_US-amy-medium", path: "/voices/en_US-amy-medium.onnx" },
  { id: "en_US-lessac-high", path: "/voices/en_US-lessac-high.onnx" },
];

test("speech text strips markdown and code, and collapses whitespace", () => {
  assert.equal(
    prepareSpeechText("# **Hello** [world](https://example.com)\n```ts\nconst x = 1;\n```\n`code`  here"),
    "Hello world code here",
  );
  assert.equal(prepareSpeechText("   \n\n"), "");
});

test("speech text is capped", () => {
  const prepared = prepareSpeechText("word ".repeat(200), 40);
  assert.ok(prepared.length <= 40);
  assert.ok(prepared.endsWith("…"));
  assert.equal(prepareSpeechText("short", MAX_SPEECH_CHARS), "short");
});

test("voice resolution prefers the setting, then a sensible English default", () => {
  assert.equal(resolveSpeechVoice(voices, "en_GB-alan-medium")?.id, "en_GB-alan-medium");
  assert.equal(resolveSpeechVoice(voices, "missing")?.id, DEFAULT_SPEECH_VOICE);
  assert.equal(resolveSpeechVoice([voices[1]], null)?.id, "en_US-amy-medium");
  assert.equal(resolveSpeechVoice([{ id: "de_DE-thorsten", path: "/x.onnx" }], null)?.id, "de_DE-thorsten");
  assert.equal(resolveSpeechVoice([], null), null);
  assert.equal(voiceIdForModel("/voices/en_US-amy-medium.onnx"), "en_US-amy-medium");
});

test("piper arguments are an array, never a shell string", () => {
  assert.deepEqual(buildPiperArgs("/voices/en_US-amy-medium.onnx", "/tmp/out.wav"), [
    "--model",
    "/voices/en_US-amy-medium.onnx",
    "--output_file",
    "/tmp/out.wav",
  ]);
  assert.deepEqual(buildPiperArgs("/v.onnx", "/tmp/out.wav", 1.2), [
    "--model",
    "/v.onnx",
    "--output_file",
    "/tmp/out.wav",
    "--length-scale",
    "1.2",
  ]);
});
