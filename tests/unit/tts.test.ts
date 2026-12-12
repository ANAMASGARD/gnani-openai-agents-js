import { createGnani } from "gnani-ai";
import { expect, it, vi } from "vitest";
import { pcmChunks } from "../../src/audio.js";
import { GnaniSpeechError, GnaniTTS, TIMBRE_VOICES } from "../../src/index.js";
import { splitText } from "../../src/tts.js";

const apiKey = "fake";
async function collect(input: AsyncIterable<Uint8Array>) {
  const out = [];
  for await (const bytes of input) {
    expect(bytes.length % 2).toBe(0);
    out.push(...bytes);
  }
  return out;
}
async function* pieces(...parts: number[][]) {
  for (const part of parts) yield new Uint8Array(part);
}
it("reassembles partial PCM samples without allowing a header or truncated audio", async () => {
  expect(await collect(pcmChunks(pieces([1], [2, 3], [4, 5], [6])))).toEqual([1, 2, 3, 4, 5, 6]);
  for (const input of [
    pieces(),
    pieces([1]),
    pieces([1, 2, 3, 4], [5]),
    pieces([82], [73, 70, 70]),
    pieces([79, 103, 103, 83]),
  ])
    await expect(collect(pcmChunks(input))).rejects.toThrow();
});
it("validates voices, speeds, formats, tags and lengths before dispatch", async () => {
  expect(TIMBRE_VOICES["timbre-v2.5"]).toHaveLength(42);
  expect(TIMBRE_VOICES["timbre-v3.0"]).toHaveLength(34);
  expect(() => new GnaniTTS({ apiKey, voice: "Nalini" })).toThrow("Voice");
  expect(() => new GnaniTTS({ apiKey, speed: 0.9 })).toThrow("speed");
  expect(() => new GnaniTTS({ apiKey, model: "timbre-v2.5", speed: 1.2 })).toThrow("speed");
  const tts = new GnaniTTS({ apiKey, model: "timbre-v2.5" });
  await expect(tts.synthesize("<laugh> Hi", "wav")).rejects.toThrow("tag");
  await expect(tts.synthesize("hi", "mulaw")).rejects.toThrow("8000");
  await expect(tts.synthesize(" ", "wav")).rejects.toThrow("nonempty");
  await expect(tts.synthesize("X".repeat(2050), "mp3")).rejects.toThrow("2048");
});
it("splits at safe boundaries without corrupting tags or Unicode", () => {
  const text = `${"a".repeat(2040)} <clears throat> ${"💛".repeat(1030)}`;
  const parts = [...splitText(text, "timbre-v3.0")];
  expect(parts.join("")).toBe(text);
  expect(parts.some((x) => x.includes("<clears throat>"))).toBe(true);
  expect(parts.every((x) => x.length <= 2048 && !/[\uD800-\uDFFF]/u.test(x))).toBe(true);
});
it("orders long REST synthesis requests", async () => {
  const sent: string[] = [];
  const client = createGnani({
    apiKey,
    fetch: async (_, init) => {
      sent.push(JSON.parse(String(init?.body)).text);
      return new Response(Uint8Array.of(sent.length, 0), {
        headers: { "content-type": "audio/pcm" },
      });
    },
  });
  const text = `${"a".repeat(2048)}next`;
  expect(await collect(new GnaniTTS({ client, transport: "rest" }).stream(text))).toEqual([
    1, 0, 2, 0,
  ]);
  expect(sent.join("")).toBe(text);
});
it("rejects interrupted SSE responses", async () => {
  const client = createGnani({
    apiKey,
    fetch: async () =>
      new Response('event: audio\ndata: {"audio":"AQIDBA=="}\n\n', {
        headers: { "content-type": "text/event-stream" },
      }),
  });
  await expect(collect(new GnaniTTS({ client }).stream("hello"))).rejects.toThrow(GnaniSpeechError);
});
it.each(["sse", "websocket"] as const)(
  "limits read-ahead and closes %s on early return",
  async (transport) => {
    const client = createGnani({ apiKey });
    const cancel = vi.fn(),
      close = vi.fn(),
      pull = vi.fn((c: ReadableStreamDefaultController<Uint8Array>) =>
        c.enqueue(new Uint8Array(8)),
      );
    const generate = async () => new ReadableStream<Uint8Array>({ pull, cancel });
    vi.spyOn(client.tts, "stream").mockImplementation(generate);
    vi.spyOn(client.tts.realtime, "connect").mockResolvedValue({ close, synthesize: generate });
    const input = new GnaniTTS({ client, transport }).stream("hello");
    await input.next();
    expect(pull.mock.calls.length).toBeLessThanOrEqual(2);
    await input.return(undefined);
    expect(cancel).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledTimes(transport === "websocket" ? 1 : 0);
  },
);
it("cancels a stalled SSE body on timeout", async () => {
  const cancel = vi.fn();
  const client = createGnani({
    apiKey,
    fetch: async () =>
      new Response(new ReadableStream({ cancel }), {
        headers: { "content-type": "text/event-stream" },
      }),
  });
  await expect(
    collect(new GnaniTTS({ client, timeoutMs: 50 }).stream("hello")),
  ).rejects.toMatchObject({ name: "TimeoutError" });
  await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce());
});
