import { Agent, OpenAIProvider, Runner } from "@openai/agents";
import { createGnani } from "gnani-ai";
import { expect, it } from "vitest";
import { PACKAGE_NAME } from "../../src/index.js";

it("loads without credentials and exposes the expected SDK interfaces", () => {
  expect(PACKAGE_NAME).toBe("gnani-openai-agents");
  const speech = createGnani({ apiKey: "offline" });
  for (const method of [
    Agent,
    Runner,
    OpenAIProvider,
    speech.stt.realtime.connect,
    speech.transcription,
    speech.speech,
  ])
    expect(typeof method).toBe("function");
});
