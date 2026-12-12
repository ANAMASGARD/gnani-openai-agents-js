import { type Model, type ModelProvider, type ModelRequest, OpenAIProvider } from "@openai/agents";
import OpenAI from "openai";
import { key, timeout } from "./config.js";

export const EVON_MODEL = "evon-v3.5";
export interface EvonOptions {
  apiKey?: string;
  timeoutMs?: number;
  maxRetries?: number;
  /** Supply a dedicated OpenAI client. Only a copy is configured for Gnani. */
  client?: OpenAI;
  fetch?: NonNullable<ConstructorParameters<typeof OpenAI>[0]>["fetch"];
}

function validate({ modelSettings: s, tools, handoffs }: ModelRequest) {
  if (s.toolChoice === "required" && tools.length + (handoffs?.length ?? 0) !== 1)
    throw new Error("Evon requires exactly one tool for required tool choice");
  for (const name of [
    "store",
    "truncation",
    "promptCacheOptions",
    "promptCacheRetention",
    "text",
  ] as const) {
    if (s[name] != null) throw new Error(`Unsupported Evon option: ${name}`);
  }
  const data = s.providerData ?? {};
  for (const name of [
    "model",
    "messages",
    "tools",
    "tool_choice",
    "stream",
    "stream_options",
    "audio",
    "logprobs",
    "top_logprobs",
    "logit_bias",
    "modalities",
    "prediction",
    "store",
    "metadata",
    "service_tier",
    "verbosity",
  ]) {
    if (data[name] != null) throw new Error(`Unsupported or SDK-managed Evon option: ${name}`);
  }
  if (data.n != null && data.n !== 1) throw new Error("Evon only supports n=1");
  const effort = s.reasoning?.effort ?? data.reasoning_effort;
  if (
    s.reasoning?.summary ||
    (effort != null && !["none", "minimal", "low", "medium", "high"].includes(effort))
  )
    throw new Error("Unsupported Evon reasoning setting");
}

export function createGnaniModelProvider(options: EvonOptions = {}): ModelProvider {
  const apiKey = key(options.apiKey);
  const maxRetries = options.maxRetries ?? 0;
  if (!Number.isInteger(maxRetries) || maxRetries < 0 || maxRetries > 3)
    throw new RangeError("maxRetries must be between 0 and 3");
  const config = {
    apiKey,
    baseURL: "https://api.vachana.ai/v1",
    organization: null,
    project: null,
    timeout: timeout(options.timeoutMs),
    maxRetries,
    defaultHeaders: { "X-API-Key-ID": apiKey },
    ...(options.fetch && { fetch: options.fetch }),
  };
  const provider = new OpenAIProvider({
    openAIClient: options.client?.withOptions(config) ?? new OpenAI(config),
    useResponses: false,
    strictFeatureValidation: true,
  });
  return {
    async getModel(name = EVON_MODEL) {
      if (name !== EVON_MODEL) throw new Error("Only evon-v3.5 is supported");
      const model = await provider.getModel(name);
      return {
        async getResponse(request) {
          validate(request);
          return model.getResponse(request);
        },
        async *getStreamedResponse(request) {
          validate(request);
          yield* model.getStreamedResponse(request);
        },
        getRetryAdvice: (args) => model.getRetryAdvice?.(args),
      } satisfies Model;
    },
  };
}

export async function createGnaniEvonModel(options?: EvonOptions): Promise<Model> {
  return createGnaniModelProvider(options).getModel(EVON_MODEL);
}
