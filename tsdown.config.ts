import { defineConfig } from "tsdown";
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  platform: "neutral",
  target: "es2022",
  fixedExtension: true,
  dts: true,
  clean: true,
  deps: { neverBundle: [/^node:/, /^@openai\//, /^gnani-ai$/, /^openai$/, /^zod/] },
});
