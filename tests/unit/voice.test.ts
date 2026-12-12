import { Agent, type Model, Usage } from "@openai/agents";
import { expect, it, vi } from "vitest";
import {
  createGnaniEvonModel,
  GnaniVoicePipeline,
  type SpeechRecognizer,
  type SpeechSynthesizer,
} from "../../src/index.js";

const clip = { data: new Uint8Array([1, 0]), sampleRate: 16000 };
const stt: SpeechRecognizer = {
  async transcribe({ data }) {
    return { text: String(new Uint8Array(data)[0]) };
  },
  async *stream() {
    yield { text: "1" };
    yield { text: "2" };
  },
};
const tts: SpeechSynthesizer = {
  sampleRate: 24000,
  async *stream(text) {
    yield Uint8Array.of(Number(text), 0);
  },
};
function echoModel(): Model {
  return {
    async getResponse({ input }) {
      const text =
        typeof input === "string" ? input : JSON.stringify(input).includes('"2"') ? "2" : "1";
      return {
        usage: new Usage(),
        output: [
          {
            type: "message",
            role: "assistant",
            content: [{ type: "output_text", text }],
            status: "completed",
          },
        ],
      };
    },
    getStreamedResponse() {
      throw new Error("Unused");
    },
  };
}
function pipeline(model: Model = echoModel()) {
  return new GnaniVoicePipeline({ agent: new Agent({ name: "Echo", model }), stt, tts });
}
it("isolates shared speech and model adapters across concurrent conversations", async () => {
  const model = echoModel();
  const a = pipeline(model),
    b = pipeline(model);
  const [one, two] = await Promise.all([
    a.run(clip),
    b.run({ ...clip, data: Uint8Array.of(2, 0) }),
  ]);
  expect(one).toMatchObject({ text: "1", transcript: "1", data: clip.data, sampleRate: 24000 });
  expect(two.text).toBe("2");
  expect((await a.run(clip)).text).toBe("1");
});
it("finishes each utterance before consuming the next", async () => {
  const events = [];
  for await (const event of pipeline().stream({ sampleRate: 16000, stream: new ReadableStream() }))
    events.push(event.type);
  expect(events).toEqual([
    "transcript",
    "reply",
    "audio",
    "turnEnd",
    "transcript",
    "reply",
    "audio",
    "turnEnd",
  ]);
});
it("supports Evon with independent speech providers and cancels pending requests", async () => {
  let start!: () => void;
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  const fetch = vi.fn(
    async (_: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("stopped", "AbortError")),
        );
        start();
      }),
  );
  const voice = pipeline(await createGnaniEvonModel({ apiKey: "test", fetch }));
  const running = voice.run(clip);
  await started;
  await expect(voice.run(clip)).rejects.toThrow("current conversation");
  voice.interrupt();
  await expect(running).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("releases the active turn when playback ends early", async () => {
  const voice = pipeline();
  for await (const event of voice.stream(clip)) if (event.type === "audio") break;
  expect((await voice.run(clip)).text).toBe("1");
});
it("refuses to route an unconfigured agent to OpenAI", async () => {
  const voice = new GnaniVoicePipeline({ agent: new Agent({ name: "no model" }), stt, tts });
  await expect(voice.run(clip)).rejects.toThrow("Supply a model");
});
