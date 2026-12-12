import assert from "node:assert/strict";
import { Agent } from "@openai/agents";
import { createGnaniEvonModel, GnaniSTT, GnaniTTS, GnaniVoicePipeline } from "gnani-openai-agents";
import { verifyAudio } from "./audio.mjs";
import { question, source } from "./fixtures.mjs";
import { check, pause } from "./live.mjs";

const model = await createGnaniEvonModel();
function pipeline(language) {
  const agent = new Agent({
    name: "Tutor",
    model,
    instructions:
      "Answer the geography question with one short sentence in " +
      (language === "en-IN" ? "English" : "Hindi in Devanagari"),
    modelSettings: { reasoning: { effort: "none" }, maxTokens: 100 },
  });
  return new GnaniVoicePipeline({
    agent,
    stt: new GnaniSTT({ options: { language_code: language } }),
    tts: new GnaniTTS({ language }),
  });
}
for (const language of ["en-IN", "hi-IN"]) {
  await check(`voice ${language}`, async () => {
    const clip = await question(language);
    const answer = await pipeline(language).run(clip);
    assert.match(answer.transcript, language === "en-IN" ? /Japan/i : /भारत|राजधानी/);
    assert.match(answer.text, language === "en-IN" ? /Tokyo/i : /दिल्ली/);
    await verifyAudio([answer.data], `${language}-answer`);
  });
}
await check("streamed conversation", async () => {
  const first = await question("en-IN");
  const second = await new GnaniTTS({ sampleRate: 16000, language: "en-IN" }).synthesize(
    "What is the capital of France?",
    "pcm",
  );
  const audio = Buffer.concat([first.data, Buffer.alloc(48000), second.data]);
  await pause();
  const replies = [],
    chunks = [];
  for await (const event of pipeline("en-IN").stream({
    stream: source(audio),
    sampleRate: 16000,
  })) {
    if (event.type === "reply") replies.push(event.text);
    if (event.type === "audio") chunks.push(event.data);
    if (event.type === "turnEnd") await verifyAudio(chunks.splice(0), `turn-${replies.length}`);
  }
  assert.equal(replies.length, 2);
  assert.match(replies[0], /Tokyo/i);
  assert.match(replies[1], /Paris/i);
});
