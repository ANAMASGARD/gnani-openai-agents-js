import type { GnaniTranscriptionModelId, GnaniTranscriptionOptions } from "gnani-ai";
import { encodeWav, pcmBytes, validateFormat } from "./audio.js";
import { deadline, speechClient, timeout } from "./config.js";
import { speechFailure } from "./errors.js";
import { checkedAudio, transcript } from "./realtime.js";
import type { AudioClip, PCMFormat, SpeechOptions, Transcript } from "./types.js";

export interface GnaniSTTOptions extends SpeechOptions {
  model?: GnaniTranscriptionModelId;
  options?: GnaniTranscriptionOptions;
}

export class GnaniSTT {
  readonly #model;
  readonly #options;
  readonly #timeout;
  constructor(config: GnaniSTTOptions = {}) {
    const model = config.model ?? "prisma-v3.0";
    this.#model = speechClient(config).transcription(model);
    this.#timeout = timeout(config.timeoutMs);
    this.#options = structuredClone(config.options ?? {});
    const language = this.#options.language_code;
    if (model === "prisma-v2.5" && (language === "indic-auto" || language?.includes(",")))
      throw new Error("Prisma v2.5 requires a single language");
  }
  async transcribe(clip: AudioClip, signal?: AbortSignal): Promise<Transcript> {
    const samples = pcmBytes(clip).length / 2;
    if (samples > 30 * clip.sampleRate)
      throw new RangeError("Prisma REST accepts up to 30 seconds");
    if (this.#model.modelId === "prisma-v3.0" && samples < clip.sampleRate / 10)
      throw new RangeError("Prisma v3.0 requires at least 100 ms");
    const abortSignal = deadline(this.#timeout, signal);
    try {
      const result = await this.#model.doGenerate({
        audio: encodeWav(clip),
        mediaType: "audio/wav",
        providerOptions: { gnani: this.#options },
        abortSignal,
      });
      const meta = result.providerMetadata?.gnani;
      if (meta?.truncated) throw new Error("Truncated transcript");
      return transcript(result.text, meta?.detectedLanguageCode);
    } catch (error) {
      speechFailure("Prisma", error, abortSignal);
    }
  }

  /** Close the input to flush the last partial frame and commit the turn. */
  async *stream(
    audio: ReadableStream<Uint8Array>,
    format: PCMFormat,
    signal?: AbortSignal,
  ): AsyncGenerator<Transcript> {
    validateFormat(format, true);
    if (this.#options.language_code?.includes(","))
      throw new Error(
        "Language candidates are REST-only. Use one language or indic-auto for realtime.",
      );
    if (!this.#model.doStream) throw new Error("Prisma streaming unavailable");
    const abortSignal = deadline(this.#timeout, signal);
    const seen = new Set<string>();
    let finished = false;
    try {
      // The SDK owns frame pacing, commit, settings acknowledgement and final draining.
      const { stream } = await this.#model.doStream({
        audio: checkedAudio(audio, abortSignal),
        inputAudioFormat: { type: "audio/pcm", rate: format.sampleRate },
        providerOptions: { gnani: this.#options },
        abortSignal,
      });
      for await (const event of stream) {
        abortSignal.throwIfAborted();
        if (event.type === "error") throw event.error;
        if (event.type === "finish") {
          finished = true;
          break;
        }
        if (event.type !== "transcript-final" || !event.text.trim()) continue;
        if (event.id && seen.has(event.id)) continue;
        if (event.id) seen.add(event.id);
        yield transcript(event.text, event.providerMetadata?.gnani?.detectedLanguageCode);
      }
      if (!finished) throw new Error("Incomplete transcription");
    } catch (error) {
      speechFailure("Prisma", error, abortSignal);
    }
  }
}
