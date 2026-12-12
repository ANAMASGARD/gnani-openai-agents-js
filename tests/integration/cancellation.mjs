import assert from "node:assert/strict";
import { GnaniSTT, GnaniTTS } from "gnani-openai-agents";
import { check, pause } from "./live.mjs";

for (const transport of ["sse", "websocket"]) {
  await check(`interrupt Timbre ${transport}`, async () => {
    await pause();
    const controller = new AbortController();
    const stream = new GnaniTTS({ transport }).stream(
      "This is a short synthetic example for testing early cancellation of audio playback.",
      controller.signal,
    );
    const first = await stream.next();
    assert.ok(!first.done && first.value.length);
    controller.abort();
    try {
      await assert.rejects(stream.next(), { name: "AbortError" });
    } finally {
      await stream.return();
    }
  });
}
await check("interrupt idle Prisma input", async () => {
  await pause();
  const controller = new AbortController();
  let cancelled = false;
  const source = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(2048));
    },
    cancel() {
      cancelled = true;
    },
  });
  const stream = new GnaniSTT().stream(source, { sampleRate: 16000 }, controller.signal);
  const result = stream.next();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    await assert.rejects(result, { name: "AbortError" });
  } finally {
    clearTimeout(timer);
    await stream.return();
  }
  await pause();
  assert.ok(cancelled);
});
