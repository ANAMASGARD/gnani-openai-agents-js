import { createGnani } from "gnani-ai";
import { expect, it, vi } from "vitest";
import { encodeWav, GnaniSpeechError, GnaniSTT } from "../../src/index.js";
import { checkedAudio } from "../../src/realtime.js";

const clip = { data: new Uint8Array(3200), sampleRate: 16000 } as const;
const apiKey = "test";
it("writes a portable WAV and forwards contextual hints", async () => {
  const data = encodeWav(clip);
  expect(new TextDecoder().decode(data.subarray(0, 4))).toBe("RIFF");
  expect(new DataView(data.buffer).getUint32(24, true)).toBe(16000);
  const client = createGnani({
    apiKey,
    fetch: async (_, init) => {
      const form = init?.body as FormData;
      expect(form.get("language_code")).toBe("en-IN,hi-IN");
      expect(form.get("keyterms")).toBe('["Prisma"]');
      expect((form.get("audio_file") as File).size).toBe(3244);
      return Response.json({ success: true, transcript: "hello", detected_language_code: "en-IN" });
    },
  });
  const stt = new GnaniSTT({
    client,
    options: { language_code: "en-IN,hi-IN", keyterms: ["Prisma"] },
  });
  expect(await stt.transcribe(clip)).toEqual({ text: "hello", language: "en-IN" });
  await expect(stt.stream(new ReadableStream(), clip).next()).rejects.toThrow("REST-only");
});
it.each([0, 1, 10, 960002])("rejects invalid byte count %i before sending", async (length) => {
  await expect(
    new GnaniSTT({ apiKey }).transcribe({ ...clip, data: new ArrayBuffer(length) }),
  ).rejects.toThrow(/PCM16|seconds|100 ms/);
});
it("rejects invalid sample rates, channels, encodings and v2.5 autodetection", () => {
  for (const item of [{ channels: 2 }, { encoding: "float" }, { sampleRate: 12345 }]) {
    expect(() => encodeWav({ ...clip, ...item } as typeof clip)).toThrow();
  }
  expect(
    () => new GnaniSTT({ apiKey, model: "prisma-v2.5", options: { language_code: "indic-auto" } }),
  ).toThrow("single language");
});
it.each([401, 429, 500])("reports HTTP %i without provider text", async (status) => {
  const fetch = vi.fn(async () => Response.json({ message: "private" }, { status }));
  const stt = new GnaniSTT({ client: createGnani({ apiKey, fetch }) });
  await expect(stt.transcribe(clip)).rejects.toMatchObject({
    status,
    message: expect.not.stringContaining("private"),
  });
  expect(fetch).toHaveBeenCalledOnce();
});
it.each([
  {},
  { success: true, transcript: "" },
  { success: true, transcript: "partial", truncated: true },
])("rejects missing or truncated results", async (body) => {
  const client = createGnani({ apiKey, fetch: async () => Response.json(body) });
  await expect(new GnaniSTT({ client }).transcribe(clip)).rejects.toThrow(GnaniSpeechError);
});
it("emits only unique final segments and cancels the source on disconnect", async () => {
  const client = createGnani({ apiKey });
  const model = client.transcription("prisma-v3.0");
  vi.spyOn(client, "transcription").mockReturnValue(model);
  const cancel = vi.fn();
  model.doStream = async ({ audio }) => ({
    stream: new ReadableStream({
      start(c) {
        c.enqueue({ type: "transcript-partial", text: "par" });
        for (const id of ["one", "one", "two"])
          c.enqueue({ type: "transcript-final", text: "hello", id });
        c.close();
        void audio.cancel();
      },
    }),
  });
  const received: string[] = [];
  const task = async () => {
    for await (const item of new GnaniSTT({ client }).stream(new ReadableStream({ cancel }), clip))
      received.push(item.text);
  };
  await expect(task()).rejects.toThrow(GnaniSpeechError);
  expect(received).toEqual(["hello", "hello"]);
  expect(cancel).toHaveBeenCalledOnce();
});
it("preserves odd chunks but rejects incomplete samples and empty streams", async () => {
  for (const chunks of [[], [1], [1, 1]]) {
    const input = new ReadableStream<Uint8Array>({
      start(c) {
        for (const size of chunks) c.enqueue(new Uint8Array(size));
        c.close();
      },
    });
    const read = async () => {
      for await (const _ of checkedAudio(input, new AbortController().signal)) {
      }
    };
    if (chunks.length === 2) await read();
    else await expect(read()).rejects.toThrow("PCM16");
  }
});
it("propagates pre-cancelled input", async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(new GnaniSTT({ apiKey }).transcribe(clip, controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
});
