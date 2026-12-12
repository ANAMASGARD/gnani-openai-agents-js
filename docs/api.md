# API reference

All imports come from `gnani-openai-agents`. Keep the key on the server, in
`GNANI_API_KEY` or the `apiKey` option. Install `@openai/agents` and `zod` as
peers in your app. For JavaScript and TypeScript usage see the [examples](../examples/README.md).

## Evon

`await createGnaniEvonModel(options?)` returns an Agents `Model` ready for
`new Agent({ name, model })`. `createGnaniModelProvider(options?)` returns a
`ModelProvider` for a Runner. Set the agent's model to the exported
`EVON_MODEL` (`evon-v3.5`) when using the provider.

| Setting      | Behavior                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `apiKey`     | Gnani key. Used only with the fixed Gnani Chat Completions endpoint.                                              |
| `client`     | A dedicated OpenAI client. The adapter configures a copy with Gnani credentials, URL, headers and request limits. |
| `fetch`      | Optional trusted fetch implementation. It receives the key.                                                       |
| `timeoutMs`  | Positive integer, 60,000 by default.                                                                              |
| `maxRetries` | 0 by default, at most 3. The SDK disables client retries for runner-managed retry policies.                       |

Use `new Runner({tracingDisabled: true})` for Gnani-only runs. Configure
`modelSettings: {reasoning: {effort: "none"}}` for lower latency. Thinking is
otherwise enabled by Gnani. Output length includes reasoning tokens. The
Agents SDK manages stream mode, usage reporting, tool conversion and schemas.
A required tool choice needs exactly one available tool or handoff. Prefer a
named function to force a specific call. Configure a model on each handoff
target. Use local sessions for chat history. Responses-only features and
ignored OpenAI fields such as storage and log probabilities are rejected.
Evon is text-only. See [provider differences](https://docs.gnani.ai/api/LLM/openai-compatibility).

## Prisma

`new GnaniSTT({model, options, apiKey, timeoutMs})` defaults to
`prisma-v3.0` with automatic detection. Alternatively pass a `gnani-ai` client
as `client` in place of `apiKey`. Model options go directly through the
Gnani SDK's model-specific schema.

| Model         | Language and context examples                                                                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prisma-v2.5` | `{language_code: "hi-IN", bias_list: ["Mumbai"], bias_score: 1}`. Defaults to English.                                                                                                                           |
| `prisma-v3.0` | `{language_code: "indic-auto", keyterms: ["Gnani"], topic: "Speech recognition"}`. REST also accepts up to four distinct comma-separated locales. Use a single locale or automatic detection for realtime input. |

- `await stt.transcribe(clip, signal?)` returns `{text, language?}`. The language field is present when the provider reports it. Provide `{data, sampleRate}` with raw mono signed 16-bit little-endian PCM in a Uint8Array or ArrayBuffer. Optional `channels` and `encoding` must be `1` and `pcm_s16le`. Accepted rates are 8000, 16000, 22050, 24000, 44100 and 48000 Hz. REST clips are limited to 30 seconds. Prisma v3.0 needs at least 100 ms. Decode containers first.
- `stt.stream(readable, {sampleRate}, signal?)` yields completed utterances. Supply a Web ReadableStream of PCM bytes at 8000, 16000, 44100 or 48000 Hz. The rate is required. Close the source for the last turn. A partial PCM sample at EOF is invalid. The source becomes owned by the stream and may be cancelled during cleanup.
- `encodeWav(clip)` adds a mono PCM16 WAV header for storage.

## Timbre

`new GnaniTTS(options?)` accepts the same speech credentials and timeout options.

| Setting      | Choices                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------- |
| `model`      | `timbre-v3.0` (default) or `timbre-v2.5`                                                            |
| `voice`      | Read `TIMBRE_VOICES[model]`. Defaults to Shivani on v3.0 and Nalini on v2.5.                        |
| `language`   | `auto`, or `en-IN`, `hi-IN`, `ta-IN`, `te-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `pa-IN`, `bn-IN`, `gu-IN` |
| `speed`      | Defaults to 1. Use 0.8, 1 or 1.2 for v3.0 and a number from 0.85 through 1.15 for v2.5.             |
| `sampleRate` | 24000 Hz by default. Same choices as buffered Prisma.                                               |
| `transport`  | `sse` (default), `websocket` or `rest` for `stream()`                                               |

`await tts.synthesize(text, format, signal?)` uses one REST request for a standalone
file. The typed result contains `data`, `sampleRate` and the requested `format`.
Choose `wav`, `pcm`, `mp3`, `ogg`, `opus` (Ogg Opus), `mulaw` or `alaw`.
Set 8000 Hz for the last two. Text is limited to 2048 UTF-16 code units.
Timbre v3.0 accepts [expression tags](https://docs.gnani.ai/api/TTS/tts-audio-tags)
such as `<pauses>` and `<laugh>`. Include them in the text.

`tts.stream(text, signal?)` yields Uint8Array chunks of PCM16, ready for playback
at `tts.sampleRate`. It splits long text, spaces request starts at least 1050 ms
apart and reads results in order. Break from iteration to stop playback. A stalled
consumer should abort via the signal, which also releases a pending network read.

## Conversations

Construct a `GnaniVoicePipeline` with `{agent, stt, tts, runner?, session?, timeoutMs?}`.
The default runner disables tracing and requires explicit model objects. A custom
Runner owns its model selection and tracing policy. The supplied agent must return
text. The pipeline keeps the last handoff target. Supply a persistent Agents session
if you need durable history. For independent providers implement `SpeechRecognizer`
and `SpeechSynthesizer`, or pass a different model object to your agent.

`await voice.run(clip, signal?)` returns `{transcript, text, data, sampleRate}`
with up to 32 MiB of PCM. `voice.stream(clipOrStream, signal?)` accepts a clip or
`{stream, sampleRate}`. Every finalized utterance produces a transcript event,
a reply event, audio chunks, and a turnEnd event. Iterate until input ends, or
call `interrupt()` and await termination before reusing the pipeline. Stopping
playback does not roll back session history already committed by the runner.

## Limits and errors

Speech deadlines default to 60 s for a whole operation, including input and
playback backpressure. A pipeline call defaults to 120 s. Increase both for
longer conversations within [Gnani limits](https://docs.gnani.ai/api/STT/limits).
Callers must honor cancellation in custom adapters and tools. Use one pipeline
per conversation. Rate-limit separate requests across all users of a key.
The adapters do not automatically retry speech. `GnaniSpeechError.status` carries
an HTTP status when available. Handle abort and timeout separately. Avoid
logging provider errors, inputs, authorization headers or raw SDK results.
