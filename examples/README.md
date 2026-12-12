# Server examples

Run `npm ci && npm run build` in the checkout. Set `GNANI_API_KEY` on the server.
Each example uses billable requests. Only feed synthetic or consented input to these examples.
For TypeScript substitute `npx tsx examples/typescript/chat.ts` or
`npx tsx examples/typescript/voice.ts` for the corresponding JavaScript command.

```sh
node examples/javascript/chat.js
node examples/javascript/chat.js stream
node examples/javascript/chat.js tool
node examples/javascript/chat.js schema

# This creates speech.wav, then prepares 16 kHz mono PCM input
node examples/javascript/voice.js rest
ffmpeg -i speech.wav -ac 1 -ar 16000 -f s16le question.pcm
node examples/javascript/voice.js transcribe
node examples/javascript/voice.js listen
node examples/javascript/voice.js sse > speech.pcm
node examples/javascript/voice.js websocket > realtime.pcm
node examples/javascript/voice.js agent
```

For a Next.js backend see [route.ts](nextjs/route.ts). It accepts one bounded
16 kHz mono PCM16 POST and returns a WAV response. The sample uses a separate
server-to-server `VOICE_RELAY_TOKEN`. For browser input authenticate the user's
session on the server and enforce per-user quotas before opening a provider connection.
Keep both credentials out of public environment variables and client bundles.

For live input, an AudioWorklet can send small PCM frames at the actual capture
rate through your authenticated WebSocket relay. Adapt the relay to a bounded
ReadableStream, propagate disconnects through AbortController and close the
stream to commit the last utterance. Pause capture during playback or use
headphones and echo cancellation. Do not send encoded MediaRecorder frames as PCM.
