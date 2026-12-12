export function key(value?: string): string {
  const result = (value ?? process.env.GNANI_API_KEY)?.trim();
  if (!result) throw new Error("Set GNANI_API_KEY or pass apiKey on the server.");
  return result;
}
export function timeout(value = 60000): number {
  if (!Number.isInteger(value) || value < 1 || value > 2147483647)
    throw new RangeError("timeoutMs must be a positive 32-bit integer");
  return value;
}

import { createGnani } from "gnani-ai";
import type { SpeechOptions } from "./types.js";
export function speechClient({ apiKey, client }: SpeechOptions) {
  if (client && apiKey !== undefined) throw new Error("Configure either client or apiKey");
  return client ?? createGnani({ apiKey: key(apiKey) });
}
export function deadline(ms: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const timer = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timer]) : timer;
}
