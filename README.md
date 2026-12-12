# Gnani OpenAI Agents JS

Independent TypeScript integration for the OpenAI Agents SDK. This repository builds the
`gnani-openai-agents` npm package for server-side JavaScript and TypeScript.

See the [architecture](docs/architecture.md), [roadmap](docs/roadmap.md) and [development instructions](CONTRIBUTING.md).

## Evon

Set `GNANI_API_KEY` on your server. Use the returned model on an agent, or
pass `createGnaniModelProvider()` to a Runner and select `model: "evon-v3.5"`.

```js
import { Agent, Runner } from "@openai/agents";
import { createGnaniEvonModel } from "gnani-openai-agents";

const agent = new Agent({ name: "Tutor", model: await createGnaniEvonModel() });
const runner = new Runner({ tracingDisabled: true });
const result = await runner.run(agent, "What is the capital of Japan?");
console.log(result.finalOutput);
```

## Prisma

`new GnaniSTT({model: "prisma-v3.0", options: {language_code: "indic-auto"}})`
accepts raw mono PCM16. Use `await stt.transcribe({data, sampleRate: 16000})`
for clips up to 30 seconds. Iterate `stt.stream(readable, {sampleRate: 16000})`
for realtime input. Close the readable stream to finish the turn.

## Timbre

Use `new GnaniTTS({model: "timbre-v3.0", voice: "Shivani", transport: "sse"})`.
Iterate `tts.stream(text)` for progressive mono PCM16 playback or use
`await tts.synthesize(text, "wav")` for a file. `TIMBRE_VOICES` lists voices by model.

## Voice agents

Create one `GnaniVoicePipeline({agent, stt, tts})` per conversation. The constructor
uses a private memory session and a tracing-disabled runner by default. Supply an
explicit model on every agent, including handoff targets. See the [examples](examples/README.md).
