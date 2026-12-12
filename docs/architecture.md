# Design

```text
PCM16 → GnaniSTT → utterance → Agents Runner → final text → GnaniTTS → PCM16
                                     ↕
                             tools and session
```

## Package boundary

`src/index.ts` is the public entry point. The package exports a pair of builds
and matching declarations from the same sources. Both formats load the host's
Agents SDK and Zod peers. `gnani-ai` and `openai` are runtime dependencies.
No upstream patches, server daemon, FFmpeg binary or audio device are required.
Examples use Node APIs for file input and output. All server runtimes need
Web Streams, fetch and the SDK's Node-compatible WebSocket transport.

## Model routing

`llm.ts` creates an OpenAI Chat Completions provider with one allowed model and
a fixed Gnani URL. The SDK translates prompts, schemas, tool results and streamed
deltas. The adapter rejects ignored or SDK-managed options at the model boundary.
It does not mutate global tracing, retry or client settings.

## Audio lifecycle

- `audio.ts` validates mono PCM16 and wraps buffered clips as WAV for REST.
  The caller provides the actual sample rate. Supported realtime rates travel
  through to Prisma. Unsupported rates require conversion by the caller.
- `stt.ts` and `realtime.ts` pass a checked Web Stream into the Gnani model.
  The SDK owns the partial 1024-byte frame, pacing, final padding and commit.
  Its settings acknowledgement and open utterance tracking let delayed finals
  arrive. The adapter deduplicates final IDs per stream. Deadlines bound draining.
- `tts.ts` reads from one request at a time. REST returns a whole response.
  SSE and WebSocket playback follow downstream demand. The SDK cancels a
  network read on iterator return. The adapter also closes the WebSocket in
  a finally block. Each output stream carries its own incomplete sample.
- `voice-pipeline.ts` owns cancellation, the active agent and one session per
  pipeline. It processes a finalized utterance, waits for a complete agent
  response, then yields speech before requesting the next utterance. A consumer
  can stop by breaking iteration, aborting its signal or calling `interrupt()`.
  There is no background playback queue. The buffered convenience method caps
  assembled output at 32 MiB. Use a bounded history store for long sessions.

The sequence is half-duplex. Capture and playback policy, echo cancellation,
barge-in detection and rate limits shared across different users belong to the
host application. See [API contracts](api.md) and the [relay example](../examples/README.md).
