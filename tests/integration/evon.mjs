import assert from "node:assert/strict";
import { Agent, MemorySession, Runner, tool } from "@openai/agents";
import { createGnaniEvonModel } from "gnani-openai-agents";
import { z } from "zod";
import { check } from "./live.mjs";

const model = await createGnaniEvonModel();
const runner = new Runner({ tracingDisabled: true });
const config = { model, modelSettings: { reasoning: { effort: "none" }, maxTokens: 128 } };
const agent = new Agent({ ...config, name: "Tutor" });
await check("Evon Chat Completions and session", async () => {
  const session = new MemorySession();
  const first = await runner.run(agent, "Remember the code word mango. Reply with mango.", {
    session,
  });
  assert.match(first.finalOutput, /mango/i);
  assert.ok(first.rawResponses[0].usage.totalTokens > 0);
  const next = await runner.run(agent, "What is the code word?", { session });
  assert.match(next.finalOutput, /mango/i);
});
await check("Evon streaming and usage", async () => {
  const stream = await runner.run(agent, "Capital of Japan? One word.", { stream: true });
  let text = "";
  for await (const event of stream)
    if (event.data?.type === "output_text_delta") text += event.data.delta;
  await stream.completed;
  assert.match(stream.finalOutput, /Tokyo/i);
  assert.match(text, /Tokyo/i);
  assert.ok(stream.rawResponses[0].usage.totalTokens > 0);
});
await check("Evon tool replay", async () => {
  let calls = 0;
  const lookup = tool({
    name: "lookup",
    description: "Look up the inventory word",
    parameters: z.object({}),
    execute: async () => {
      calls++;
      return "apricot";
    },
  });
  const result = await runner.run(
    new Agent({
      ...config,
      name: "Stock",
      tools: [lookup],
      modelSettings: { ...config.modelSettings, toolChoice: "lookup" },
    }),
    "Call lookup once and answer with the returned word.",
    { maxTurns: 3 },
  );
  assert.equal(calls, 1);
  assert.match(result.finalOutput, /apricot/i);
});
await check("Evon structured output", async () => {
  const result = await runner.run(
    new Agent({ ...config, name: "City", outputType: z.object({ capital: z.string() }) }),
    "Capital of France?",
  );
  assert.match(result.finalOutput.capital, /Paris/i);
});
await check("Evon handoff", async () => {
  const specialist = new Agent({
    ...config,
    name: "Specialist",
    instructions: "Reply with the single word orange.",
  });
  const router = Agent.create({
    ...config,
    name: "Router",
    instructions: "Always immediately transfer to the Specialist.",
    handoffs: [specialist],
  });
  const result = await runner.run(router, "Transfer to the Specialist.", { maxTurns: 3 });
  assert.equal(result.lastAgent?.name, "Specialist");
  assert.match(result.finalOutput, /orange/i);
});
