import "./live.mjs";
import assert from "node:assert/strict";
import { createGnani } from "gnani-ai";
export async function question(language) {
  const text = language === "en-IN" ? "What is the capital of Japan?" : "भारत की राजधानी क्या है?";
  const { audio } = await createGnani()
    .speech("timbre-v3.0")
    .doGenerate({
      text,
      language,
      voice: "Shivani",
      outputFormat: "pcm",
      providerOptions: { gnani: { audio_config: { sample_rate: 16000 } } },
      abortSignal: AbortSignal.timeout(30000),
    });
  assert.ok(audio.length > 3200 && audio.length % 2 === 0);
  return { data: audio, sampleRate: 16000 };
}
export function source(data) {
  return new ReadableStream({
    start(c) {
      c.enqueue(data.slice(0, 513));
      c.enqueue(data.slice(513));
      c.close();
    },
  });
}
