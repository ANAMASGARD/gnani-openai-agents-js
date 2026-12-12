import assert from "node:assert/strict";

assert.equal(
  process.env.GNANI_LIVE_TESTS,
  "1",
  "Set GNANI_LIVE_TESTS=1 to authorize billable testing",
);
assert.ok(process.env.GNANI_API_KEY, "Missing GNANI_API_KEY");
assert.ok(!process.env.OPENAI_API_KEY, "Remove OPENAI_API_KEY");
export const pause = () => new Promise((resolve) => setTimeout(resolve, 1150));
const original = globalThis.fetch;
let unexpected = 0;
globalThis.fetch = async (url, init) => {
  const target = new URL(url instanceof Request ? url.url : url);
  if (target.origin !== "https://api.vachana.ai") {
    unexpected++;
    throw new Error("Unexpected network destination");
  }
  await pause();
  return original(url, { ...init, redirect: "error" });
};
export async function check(label, run) {
  try {
    await run();
    assert.equal(unexpected, 0);
    console.log("PASS", label);
  } catch (error) {
    console.error(
      "FAIL",
      label,
      error.name,
      error.status ?? "",
      error.code ?? "",
      error.stack
        ?.split("\n")
        .find((line) => line.includes("tests/integration/"))
        ?.trim(),
    );
    process.exit(1);
  }
}
