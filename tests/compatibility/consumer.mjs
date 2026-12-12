import assert from "node:assert/strict";
import { Agent, Runner } from "@openai/agents";
import { createGnani } from "gnani-ai";
import { createGnaniEvonModel, GnaniSTT, GnaniTTS, GnaniVoicePipeline } from "gnani-openai-agents";

const apiKey = "offline";
const baseURL = process.argv[2];
assert.ok(baseURL.startsWith("http://127.0.0.1:"));
const bytes = Uint8Array.of(1, 2, 3, 4);
const client = createGnani({
  apiKey,
  baseURL,
  fetch: async (url, init) => {
    assert.equal(new Headers(init.headers).get("x-api-key-id"), apiKey);
    switch (new URL(url).pathname) {
      case "/stt/v3":
        return Response.json({ success: true, transcript: "Tokyo" });
      case "/api/v1/tts/inference":
        return new Response(bytes, { headers: { "content-type": "audio/pcm" } });
      case "/api/v1/tts/sse":
        return new Response('event: complete\ndata: {"audio":"AQIDBA=="}\n\n', {
          headers: { "content-type": "text/event-stream" },
        });
      default:
        throw new Error("Unexpected request");
    }
  },
});
const model = await createGnaniEvonModel({
  apiKey,
  fetch: async (url, init) => {
    assert.equal(String(url), "https://api.vachana.ai/v1/chat/completions");
    assert.equal(new Headers(init.headers).get("x-api-key-id"), apiKey);
    if (JSON.parse(init.body).stream) {
      const events = [
        {
          choices: [
            { index: 0, delta: { role: "assistant", content: "Tokyo" }, finish_reason: null },
          ],
        },
        { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
        { choices: [], usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 } },
      ];
      return new Response(
        `${events.map((event) => `data: ${JSON.stringify({ id: "completion", object: "chat.completion.chunk", model: "evon-v3.5", created: 1, ...event })}\n\n`).join("")}data: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } },
      );
    }
    return Response.json({
      id: "completion",
      model: "evon-v3.5",
      created: 1,
      object: "chat.completion",
      choices: [
        { index: 0, finish_reason: "stop", message: { role: "assistant", content: "Tokyo" } },
      ],
    });
  },
});
const agent = new Agent({ name: "Tutor", model });
const runner = new Runner({ tracingDisabled: true });
assert.equal((await runner.run(agent, "Japan?")).finalOutput, "Tokyo");
const tokens = await runner.run(agent, "Japan?", { stream: true });
for await (const _ of tokens) {
}
await tokens.completed;
assert.equal(tokens.finalOutput, "Tokyo");
assert.equal(tokens.rawResponses[0].usage.totalTokens, 8);
const stt = new GnaniSTT({ client });
const source = new ReadableStream({
  start(c) {
    c.enqueue(new Uint8Array(1023));
    c.enqueue(new Uint8Array(3));
    c.close();
  },
});
const results = [];
for await (const part of stt.stream(source, { sampleRate: 16000 })) results.push(part.text);
assert.deepEqual(results, ["Tokyo"]);
for (const transport of ["rest", "sse", "websocket"]) {
  const tts = new GnaniTTS({ client, transport });
  const pipeline = new GnaniVoicePipeline({ agent, stt, tts });
  const result = await pipeline.run({ data: new Uint8Array(3200), sampleRate: 16000 });
  assert.equal(result.text, "Tokyo");
  assert.deepEqual([...result.data], [...bytes]);
  if (transport === "websocket")
    await assert.rejects(tts.stream("disconnect").next(), { name: "GnaniSpeechError" });
}
console.log("PASS runner, buffered voice, REST, SSE, WebSockets, late final and disconnect");
