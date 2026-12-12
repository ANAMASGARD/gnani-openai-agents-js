import assert from "node:assert/strict";
import { GnaniSTT } from "gnani-openai-agents";
import { question, source } from "./fixtures.mjs";
import { check, pause } from "./live.mjs";

for (const lang of ["en-IN", "hi-IN"]) {
  const clip = await question(lang);
  const expected = lang === "en-IN" ? /japan/i : /राजधानी|भारत/;
  for (const model of ["prisma-v2.5", "prisma-v3.0"]) {
    const stt = new GnaniSTT({ model, options: { language_code: lang } });
    await check(`${model} REST ${lang}`, async () =>
      assert.match((await stt.transcribe(clip)).text, expected),
    );
    await check(`${model} WebSocket ${lang}`, async () => {
      await pause();
      const parts = [];
      for await (const part of stt.stream(source(clip.data), { sampleRate: 16000 }))
        parts.push(part.text);
      assert.match(parts.join(" "), expected);
      assert.equal(new Set(parts).size, parts.length);
    });
  }
  if (lang === "hi-IN")
    await check("Prisma v3.0 language detection", async () => {
      const result = await new GnaniSTT().transcribe(clip);
      assert.match(result.text, expected);
      assert.equal(result.language, "hi-IN");
    });
}
