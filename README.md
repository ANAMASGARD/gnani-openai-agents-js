![Gnani × OpenAI Agent SDK](https://raw.githubusercontent.com/ANAMASGARD/gnani-openai-agents-js/main/docs/assets/gnani-agents-banner.png)

# Gnani Agents for JavaScript and TypeScript

Use Evon v3.5 with the OpenAI Agents SDK, transcribe speech with Prisma, and
generate audio with Timbre. The three adapters work independently or together
in a turn-based voice agent. This is an independent server-side integration.

| Model                | Interfaces                                                                         |
| -------------------- | ---------------------------------------------------------------------------------- |
| Evon v3.5            | Chat Completions, streamed tokens, tools, handoffs, sessions and structured output |
| Prisma v2.5 and v3.0 | REST, realtime WebSocket                                                           |
| Timbre v2.5 and v3.0 | REST, SSE, realtime WebSocket                                                      |

## Install

Use Node 22.12 or newer, Bun or Deno. ESM and CommonJS builds include TypeScript
declarations. Use `gnani-agents` for new projects. Existing applications can
keep installing and importing `gnani-openai-agents`. Both names use this
repository and the same Gnani APIs. Starting with 0.1.1, the longer name
loads the matching version of `gnani-agents`.

Choose one command for your project.

```sh
npm install gnani-agents@0.1.1 @openai/agents@^0.23.2 zod@^4.6.7
pnpm add gnani-agents@0.1.1 @openai/agents@^0.23.2 zod@^4.6.7
yarn add gnani-agents@0.1.1 @openai/agents@^0.23.2 zod@^4.6.7
bun add gnani-agents@0.1.1 @openai/agents@^0.23.2 zod@^4.6.7
deno add npm:gnani-agents@0.1.1 npm:@openai/agents@^0.23.2 npm:zod@^4.6.7
```

See the [tested runtimes and Deno permissions](https://github.com/ANAMASGARD/gnani-openai-agents-js/blob/main/docs/compatibility.md).
Keep credentials on the server. All real requests use your Gnani account and can incur charges.

## Evon

Set `GNANI_API_KEY` on your server. Use the returned model on an agent, or
pass `createGnaniModelProvider()` to a Runner and select `model: "evon-v3.5"`.

```js
import { Agent, Runner } from "@openai/agents";
import { createGnaniEvonModel } from "gnani-agents";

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
explicit model on every agent, including handoff targets. See the [examples](https://github.com/ANAMASGARD/gnani-openai-agents-js/tree/main/examples).

```js
import { Agent } from "@openai/agents";
import { readFile, writeFile } from "node:fs/promises";
import {
  createGnaniEvonModel,
  encodeWav,
  GnaniSTT,
  GnaniTTS,
  GnaniVoicePipeline,
} from "gnani-agents";

const voice = new GnaniVoicePipeline({
  agent: new Agent({ name: "Tutor", model: await createGnaniEvonModel() }),
  stt: new GnaniSTT(),
  tts: new GnaniTTS({ transport: "sse" }),
});
const reply = await voice.run({ data: await readFile("question.pcm"), sampleRate: 16000 });
await writeFile("answer.wav", encodeWav(reply));
```

Use `voice.stream({stream, sampleRate: 16000})` to process successive utterances.
Consume `transcript`, `reply`, `audio` and `turnEnd` events in order.
Call `voice.interrupt()` to cancel. The agent finishes its answer before audio
playback starts. For live capture, relay audio through your authenticated backend.

- [API and limits](https://github.com/ANAMASGARD/gnani-openai-agents-js/blob/main/docs/api.md)
- [Design](https://github.com/ANAMASGARD/gnani-openai-agents-js/blob/main/docs/architecture.md)
- [Test evidence](https://github.com/ANAMASGARD/gnani-openai-agents-js/blob/main/docs/validation.md)
- [Development](https://github.com/ANAMASGARD/gnani-openai-agents-js/blob/main/CONTRIBUTING.md)

MIT licensed. Maintained by Gaurav Chaudhary.
