import { type Agent, MemorySession, Runner, type Session } from "@openai/agents";
import { joinBytes } from "./audio.js";
import { deadline, timeout } from "./config.js";
import type { AudioClip, PCMFormat, Transcript } from "./types.js";

export interface SpeechRecognizer {
  transcribe(clip: AudioClip, signal?: AbortSignal): Promise<Transcript>;
  stream(
    input: ReadableStream<Uint8Array>,
    format: PCMFormat,
    signal?: AbortSignal,
  ): AsyncIterable<Transcript>;
}
export interface SpeechSynthesizer {
  readonly sampleRate: number;
  stream(text: string, signal?: AbortSignal): AsyncIterable<Uint8Array>;
}
export interface GnaniVoicePipelineOptions {
  agent: Agent;
  stt: SpeechRecognizer;
  tts: SpeechSynthesizer;
  runner?: Runner;
  session?: Session;
  timeoutMs?: number;
}
export type VoiceInput = AudioClip | (PCMFormat & { stream: ReadableStream<Uint8Array> });
export type VoiceEvent =
  | { type: "transcript"; text: string }
  | { type: "reply"; text: string }
  | { type: "audio"; data: Uint8Array; sampleRate: number }
  | { type: "turnEnd" };
export interface VoiceResult extends AudioClip {
  data: Uint8Array;
  transcript: string;
  text: string;
}

/** One pipeline owns one conversation. Model adapters can be shared. */
export class GnaniVoicePipeline {
  readonly #stt;
  readonly #tts;
  readonly #runner;
  readonly #session;
  readonly #timeout;
  #agent;
  #active: AbortController | undefined;
  constructor(options: GnaniVoicePipelineOptions) {
    this.#stt = options.stt;
    this.#tts = options.tts;
    this.#agent = options.agent;
    this.#session = options.session ?? new MemorySession();
    this.#timeout = timeout(options.timeoutMs ?? 120000);
    this.#runner =
      options.runner ??
      new Runner({
        tracingDisabled: true,
        modelProvider: {
          getModel() {
            throw new Error("Supply a model on every agent or configure a Runner");
          },
        },
      });
  }
  interrupt() {
    this.#active?.abort();
  }

  async *stream(input: VoiceInput, signal?: AbortSignal): AsyncGenerator<VoiceEvent> {
    if (this.#active) throw new Error("Finish or interrupt the current conversation stream first");
    const controller = new AbortController();
    const lifetime = deadline(this.#timeout, signal);
    const active = AbortSignal.any([lifetime, controller.signal]);
    this.#active = controller;
    try {
      const transcripts =
        "stream" in input
          ? this.#stt.stream(input.stream, input, active)
          : [await this.#stt.transcribe(input, active)];
      for await (const transcript of transcripts) {
        active.throwIfAborted();
        yield { type: "transcript", text: transcript.text };
        active.throwIfAborted();
        const result = await this.#runner.run(this.#agent, transcript.text, {
          signal: active,
          session: this.#session,
        });
        active.throwIfAborted();
        const text = result.finalOutput;
        if (typeof text !== "string" || !text.trim())
          throw new Error("Voice agents must return a nonempty text reply");
        this.#agent = result.lastAgent ?? this.#agent;
        yield { type: "reply", text };
        active.throwIfAborted();
        let played = false;
        for await (const data of this.#tts.stream(text, active)) {
          active.throwIfAborted();
          if (!data.length || data.length % 2)
            throw new Error("Invalid PCM16 audio from synthesizer");
          played = true;
          yield { type: "audio", data, sampleRate: this.#tts.sampleRate };
        }
        active.throwIfAborted();
        if (!played) throw new Error("No speech returned");
        yield { type: "turnEnd" };
      }
    } finally {
      controller.abort();
      this.#active = undefined;
    }
  }

  async run(clip: AudioClip, signal?: AbortSignal): Promise<VoiceResult> {
    const chunks: Uint8Array[] = [];
    let bytes = 0,
      transcript = "",
      text = "";
    for await (const event of this.stream(clip, signal)) {
      if (event.type === "transcript") transcript = event.text;
      if (event.type === "reply") text = event.text;
      if (event.type === "audio") {
        bytes += event.data.length;
        if (bytes > 32 * 1024 * 1024)
          throw new RangeError("Buffered output exceeds 32 MiB. Use stream().");
        chunks.push(event.data);
      }
    }
    return { transcript, text, data: joinBytes(chunks), sampleRate: this.#tts.sampleRate };
  }
}
