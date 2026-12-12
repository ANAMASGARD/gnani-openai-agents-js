import type { GnaniSpeechModelId, GnaniStreamingSpeechOptions } from "gnani-ai";
import { joinBytes, pcmChunks, validateFormat } from "./audio.js";
import { deadline, speechClient, timeout } from "./config.js";
import { speechFailure } from "./errors.js";
import type { SpeechOptions } from "./types.js";
import { TIMBRE_VOICES } from "./voices.js";

const languages = [
  "en-IN",
  "hi-IN",
  "bn-IN",
  "gu-IN",
  "kn-IN",
  "ml-IN",
  "mr-IN",
  "pa-IN",
  "ta-IN",
  "te-IN",
  "auto",
] as const;
const tags = new Set([
  "laugh",
  "giggle",
  "sigh",
  "exhales",
  "sniffles",
  "yawns",
  "coughs",
  "clears throat",
  "whispers",
  "shouting",
  "excited",
  "slow",
  "pauses",
]);
export type SpeechFormat = NonNullable<GnaniStreamingSpeechOptions["outputFormat"]>;
export type SpeechTransport = "rest" | "sse" | "websocket";
export interface GnaniTTSOptions extends SpeechOptions {
  model?: GnaniSpeechModelId;
  voice?: string;
  language?: (typeof languages)[number];
  speed?: number;
  sampleRate?: 8000 | 16000 | 22050 | 24000 | 44100 | 48000;
  transport?: SpeechTransport;
}
export interface SpeechFile<F extends SpeechFormat = SpeechFormat> {
  data: Uint8Array;
  format: F;
  sampleRate: number;
}

function validateText(text: string, model: GnaniSpeechModelId) {
  if (!text.trim()) throw new TypeError("Timbre needs nonempty text");
  for (const match of text.matchAll(/<([^<>]+)>/gu)) {
    if (model !== "timbre-v3.0" || !tags.has(match[1] ?? ""))
      throw new Error("Unsupported Timbre audio tag");
  }
}
export function* splitText(text: string, model: GnaniSpeechModelId) {
  validateText(text, model);
  // Prefer word boundaries. Fall back to code points for long, unbroken words.
  let part = "";
  for (const match of text.matchAll(/<[^<>]+>|\s+|[^\s<]+|</gu)) {
    const word = match[0];
    if (part.length + word.length > 2048) {
      if (part.trim()) yield part;
      part = "";
    }
    if (word.length <= 2048) {
      part += word;
      continue;
    }
    for (const point of word) {
      if (part.length + point.length > 2048) {
        if (part.trim()) yield part;
        part = "";
      }
      part += point;
    }
  }
  if (part.trim()) yield part;
}

export class GnaniTTS {
  readonly #client;
  readonly #config;
  readonly #timeout;
  readonly #transport;
  readonly sampleRate;
  constructor(options: GnaniTTSOptions = {}) {
    const {
      model = "timbre-v3.0",
      language = "auto",
      speed = 1,
      transport = "sse",
      sampleRate = 24000,
    } = options;
    const voice = options.voice ?? (model === "timbre-v3.0" ? "Shivani" : "Nalini");
    if (
      !Object.hasOwn(TIMBRE_VOICES, model) ||
      !(TIMBRE_VOICES[model] as readonly string[]).includes(voice)
    )
      throw new RangeError("Voice does not belong to this Timbre model");
    if (!languages.includes(language)) throw new RangeError("Unsupported Timbre language");
    if (
      !Number.isFinite(speed) ||
      (model === "timbre-v3.0" ? ![0.8, 1, 1.2].includes(speed) : speed < 0.85 || speed > 1.15)
    )
      throw new RangeError("Invalid speed for Timbre model");
    if (!["rest", "sse", "websocket"].includes(transport))
      throw new RangeError("Invalid transport");
    validateFormat({ sampleRate });
    this.#config = { model, language, voice, speed };
    this.sampleRate = sampleRate;
    this.#transport = transport;
    this.#timeout = timeout(options.timeoutMs);
    this.#client = speechClient(options);
  }

  async #rest(text: string, outputFormat: SpeechFormat, abortSignal: AbortSignal) {
    const result = await this.#client.speech(this.#config.model).doGenerate({
      ...this.#config,
      text,
      outputFormat,
      abortSignal,
      providerOptions: { gnani: { audio_config: { sample_rate: this.sampleRate } } },
    });
    if (typeof result.audio === "string") throw new Error("Unexpected encoded response");
    return result.audio;
  }

  /** Standalone files use one REST request to avoid concatenating containers. */
  async synthesize<F extends SpeechFormat>(
    text: string,
    format: F,
    signal?: AbortSignal,
  ): Promise<SpeechFile<F>> {
    if (!["wav", "ogg", "opus", "mp3", "pcm", "mulaw", "alaw"].includes(format))
      throw new RangeError("Invalid audio format");
    if ((format === "mulaw" || format === "alaw") && this.sampleRate !== 8000)
      throw new RangeError("G.711 requires 8000 Hz");
    if (text.length > 2048) throw new RangeError("Use stream() for more than 2048 characters");
    validateText(text, this.#config.model);
    const abortSignal = deadline(this.#timeout, signal);
    try {
      let data = await this.#rest(text, format, abortSignal);
      if (format === "pcm") {
        const chunks = [];
        for await (const chunk of pcmChunks(single(data))) chunks.push(chunk);
        data = joinBytes(chunks);
      }
      return { data, format, sampleRate: this.sampleRate };
    } catch (error) {
      speechFailure("Timbre", error, abortSignal);
    }
  }

  /** Progressive playback always yields mono PCM16 without a container. */
  async *stream(text: string, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
    const abortSignal = deadline(this.#timeout, signal);
    let previous = 0;
    for (const part of splitText(text, this.#config.model)) {
      abortSignal.throwIfAborted();
      const wait = previous + 1050 - Date.now();
      if (wait > 0) await pause(wait, abortSignal);
      previous = Date.now();
      const request = {
        ...this.#config,
        text: part,
        outputFormat: "pcm" as const,
        audio_config: { sample_rate: this.sampleRate },
        abortSignal,
      };
      try {
        if (this.#transport === "rest") {
          yield* pcmChunks(single(await this.#rest(part, "pcm", abortSignal)));
        } else if (this.#transport === "sse") {
          yield* pcmChunks(await this.#client.tts.stream(request));
        } else {
          const connection = await this.#client.tts.realtime.connect({ abortSignal });
          try {
            yield* pcmChunks(await connection.synthesize(request));
          } finally {
            connection.close();
          }
        }
      } catch (error) {
        speechFailure("Timbre", error, abortSignal);
      }
    }
  }
}
async function* single(data: Uint8Array) {
  yield data;
}
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}
