import assert from "node:assert/strict";
import { Agent, Runner } from "@openai/agents";
import { createGnaniEvonModel, GnaniSTT, GnaniTTS } from "gnani-openai-agents";
import { verifyAudio } from "./audio.mjs";
import { check, pause } from "./live.mjs";

await check("Evon", async () => {
  const agent = new Agent({
    name: "Tutor",
    model: await createGnaniEvonModel(),
    modelSettings: { reasoning: { effort: "none" }, maxTokens: 64 },
  });
  const result = await new Runner({ tracingDisabled: true }).run(
    agent,
    "Capital of Japan? One word.",
  );
  assert.match(result.finalOutput, /Tokyo/i);
});
for (const version of ["v2.5", "v3.0"]) {
  const stt = new GnaniSTT({ model: `prisma-${version}`, options: { language_code: "en-IN" } });
  for (const transport of ["rest", "sse", "websocket"]) {
    await check(`${version} ${transport}`, async () => {
      const tts = new GnaniTTS({
        model: `timbre-${version}`,
        transport,
        language: "en-IN",
        sampleRate: 16000,
      });
      if (transport === "websocket") await pause();
      const data = await verifyAudio(
        tts.stream("Hello from Mumbai, India."),
        `${version}-${transport}`,
        16000,
      );
      if (transport === "rest") {
        const reply = await stt.transcribe({ data, sampleRate: 16000 });
        assert.match(reply.text, /Mumbai|India/i);
      }
      if (transport === "websocket") {
        await pause();
        const input = new ReadableStream({
          start(c) {
            c.enqueue(data);
            c.close();
          },
        });
        const words = [];
        for await (const part of stt.stream(input, { sampleRate: 16000 })) words.push(part.text);
        assert.match(words.join(" "), /Mumbai|India/i);
      }
    });
  }
}
