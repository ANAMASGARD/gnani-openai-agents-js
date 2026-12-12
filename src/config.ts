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
