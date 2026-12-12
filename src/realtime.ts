import type { Transcript } from "./types.js";

export function checkedAudio(audio: ReadableStream<Uint8Array>, signal: AbortSignal) {
  let bytes = 0;
  return audio.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        if (!(chunk instanceof Uint8Array)) throw new TypeError("Expected PCM bytes");
        if (chunk.length) controller.enqueue(chunk);
        bytes += chunk.length;
      },
      flush() {
        if (!bytes || bytes % 2) throw new TypeError("Expected nonempty complete PCM16 samples");
      },
    }),
    { signal },
  );
}

export function transcript(text: string, language: unknown): Transcript {
  if (!text.trim()) throw new Error("No speech detected");
  return typeof language === "string" ? { text, language } : { text };
}
