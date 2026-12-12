import { createGnani } from "gnani-ai";
import { expect, it, vi } from "vitest";
import { GnaniSTT, GnaniTTS } from "../../src/index.js";

it("cancels an idle input when the SDK fails during setup", async () => {
  const client = createGnani({ apiKey: "test" });
  const model = client.transcription("prisma-v3.0");
  vi.spyOn(client, "transcription").mockReturnValue(model);
  const cancel = vi.fn();
  model.doStream = async ({ audio }) => {
    await audio.cancel();
    throw new Error("private provider response");
  };
  const input = new ReadableStream<Uint8Array>({ cancel });
  const iterator = new GnaniSTT({ client }).stream(input, { sampleRate: 16000 });
  await expect(iterator.next()).rejects.toThrow("Prisma returned invalid data");
  expect(cancel).toHaveBeenCalledOnce();
});
it("never opens speech sockets for pre-cancelled requests", async () => {
  const client = createGnani({ apiKey: "test" });
  const connect = vi.spyOn(client.tts.realtime, "connect");
  const signal = AbortSignal.abort();
  const input = new ReadableStream<Uint8Array>();
  const iterator = new GnaniSTT({ client }).stream(input, { sampleRate: 16000 }, signal);
  await expect(iterator.next()).rejects.toBe(signal.reason);
  const stream = new GnaniTTS({ client, transport: "websocket" }).stream("text", signal);
  await expect(stream.next()).rejects.toBe(signal.reason);
  expect(connect).not.toHaveBeenCalled();
  expect(input.locked).toBe(false);
});
it("closes the websocket even if synthesis fails before the first frame", async () => {
  const client = createGnani({ apiKey: "test" });
  const close = vi.fn();
  vi.spyOn(client.tts.realtime, "connect").mockResolvedValue({
    close,
    async synthesize() {
      throw new Error("private");
    },
  });
  const iterator = new GnaniTTS({ client, transport: "websocket" }).stream("text");
  await expect(iterator.next()).rejects.toThrow("Timbre returned invalid data");
  expect(close).toHaveBeenCalledOnce();
});
