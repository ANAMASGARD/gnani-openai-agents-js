import { Agent, Runner } from "@openai/agents";
import OpenAI from "openai";
import { expect, it, vi } from "vitest";
import {
  createGnaniEvonModel,
  createGnaniModelProvider,
  type EvonOptions,
} from "../../src/index.js";

const runner = new Runner({ tracingDisabled: true });
const usage = { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 };
const base = { id: "chatcmpl-test", model: "evon-v3.5", created: 123 };
const message = { role: "assistant", content: "Tokyo" };
const reply = () =>
  Response.json({
    ...base,
    object: "chat.completion",
    choices: [{ index: 0, finish_reason: "stop", message }],
    usage,
  });
async function agent(fetch: EvonOptions["fetch"], options: EvonOptions = {}) {
  return new Agent({
    name: "Tutor",
    model: await createGnaniEvonModel({ apiKey: "test", fetch, ...options }),
  });
}
it("targets only Gnani with an independent copy of the supplied client", async () => {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => reply());
  const client = new OpenAI({ apiKey: "unused", fetch });
  const provider = createGnaniModelProvider({ apiKey: "test", client });
  const result = await new Runner({ modelProvider: provider, tracingDisabled: true }).run(
    new Agent({ name: "Tutor", model: "evon-v3.5" }),
    "Japan?",
  );
  expect(result.finalOutput).toBe("Tokyo");
  expect(result.rawResponses[0]?.usage.totalTokens).toBe(8);
  const [url, init] = fetch.mock.calls[0] ?? [];
  expect(String(url)).toBe("https://api.vachana.ai/v1/chat/completions");
  expect(new Headers(init?.headers).get("X-API-Key-ID")).toBe("test");
  expect(JSON.parse(String(init?.body))).toMatchObject({ model: "evon-v3.5", stream: false });
  expect(client.apiKey).toBe("unused");
  await expect(provider.getModel("gpt-4")).rejects.toThrow("evon");
});
it("accounts for the stream's final usage chunk", async () => {
  const bot = await agent(async (_, init) => {
    expect(JSON.parse(String(init?.body))).toMatchObject({
      stream: true,
      stream_options: { include_usage: true },
    });
    const events = [
      { choices: [{ index: 0, delta: message, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
      { choices: [], usage },
    ];
    return new Response(
      `${events
        .map(
          (e) => `data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", ...e })}\n\n`,
        )
        .join("")}data: [DONE]\n\n`,
      { headers: { "content-type": "text/event-stream" } },
    );
  });
  const stream = await runner.run(bot, "Japan?", { stream: true });
  for await (const _ of stream) {
  }
  await stream.completed;
  expect(stream.finalOutput).toBe("Tokyo");
  expect(stream.rawResponses[0]?.usage.totalTokens).toBe(8);
});
it.each([401, 429, 500])("surfaces HTTP %i without default retries", async (status) => {
  const fetch = vi.fn(async () => Response.json({ error: { message: "rejected" } }, { status }));
  await expect(runner.run(await agent(fetch), "question")).rejects.toMatchObject({ status });
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("limits retries on transient failures", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response("", { status: 429, headers: { "retry-after-ms": "1" } }))
    .mockResolvedValueOnce(reply());
  expect((await runner.run(await agent(fetch, { maxRetries: 1 }), "q")).finalOutput).toBe("Tokyo");
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("propagates connection failures, timeouts and bad responses", async () => {
  for (const fetch of [
    async () => {
      throw new Error("offline");
    },
    async () => Response.json({ choices: [] }),
    async (_: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("timeout", "AbortError")),
        ),
      ),
  ]) {
    await expect(runner.run(await agent(fetch, { timeoutMs: 30 }), "q")).rejects.toThrow();
  }
});
it("rejects missing credentials, invalid limits and ignored options", async () => {
  await expect(createGnaniEvonModel()).rejects.toThrow("GNANI_API_KEY");
  for (const option of [{ maxRetries: 9 }, { timeoutMs: Infinity }])
    await expect(agent(undefined, option)).rejects.toThrow(RangeError);
  const fetch = vi.fn();
  const bot = await agent(fetch);
  for (const modelSettings of [
    { store: true },
    { providerData: { stream: true } },
    { providerData: { metadata: {} } },
    { toolChoice: "required" },
  ]) {
    await expect(runner.run(bot.clone({ modelSettings }), "q")).rejects.toThrow("Evon");
  }
  expect(fetch).not.toHaveBeenCalled();
});
