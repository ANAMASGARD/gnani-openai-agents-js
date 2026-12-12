import assert from "node:assert/strict";
import { GnaniTTS } from "gnani-openai-agents";
import { verifyAudio } from "./audio.mjs";
import { check, pause } from "./live.mjs";

for (const model of ["timbre-v2.5", "timbre-v3.0"]) {
  for (const transport of ["rest", "sse", "websocket"]) {
    const tts = new GnaniTTS({ model, transport, language: "en-IN" });
    await check(`${model} ${transport}`, async () => {
      if (transport === "websocket") await pause();
      await verifyAudio(tts.stream("Hello from Mumbai, India."), `${model}-${transport}`);
    });
  }
}
await check("Timbre v3.0 tagged WAV", async () => {
  const { data } = await new GnaniTTS({ language: "en-IN" }).synthesize(
    "Hello <pauses> Mumbai.",
    "wav",
  );
  assert.equal(Buffer.from(data).toString("ascii", 0, 4), "RIFF");
  assert.ok(data.length > 12000);
});
