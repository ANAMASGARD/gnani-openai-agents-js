import { Agent, Runner, tool } from "@openai/agents";
import { createGnaniEvonModel } from "gnani-openai-agents";
import { z } from "zod";

const model = await createGnaniEvonModel();
const runner = new Runner({ tracingDisabled: true });
const agent = new Agent({ name: "Tutor", model, modelSettings: { reasoning: { effort: "none" } } });
const mode = process.argv[2] ?? "chat";
if (mode === "stream") {
  const result = await runner.run(agent, "What is the capital of Japan?", { stream: true });
  for await (const event of result) {
    if (event.type === "raw_model_stream_event" && event.data.type === "output_text_delta")
      process.stdout.write(event.data.delta);
  }
  await result.completed;
} else if (mode === "tool") {
  const stock = tool({
    name: "stock",
    description: "Read stock count",
    parameters: z.object({}),
    execute: async () => 7,
  });
  const bot = agent.clone({
    tools: [stock],
    modelSettings: { toolChoice: "stock", reasoning: { effort: "none" } },
  });
  console.log((await runner.run(bot, "Call stock once, then report the number.")).finalOutput);
} else if (mode === "schema") {
  const bot = new Agent({ name: "Geography", model, outputType: z.object({ city: z.string() }) });
  console.log((await runner.run(bot, "Capital of Japan?")).finalOutput?.city);
} else {
  console.log((await runner.run(agent, "What is the capital of Japan?")).finalOutput);
}
