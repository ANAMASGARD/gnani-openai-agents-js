import { readFile, writeFile } from "node:fs/promises";
import { Agent } from "@openai/agents";
import {
  createGnaniEvonModel,
  encodeWav,
  GnaniSTT,
  GnaniTTS,
  GnaniVoicePipeline,
} from "gnani-openai-agents";

const mode = process.argv[2] ?? "agent";
const stt = new GnaniSTT();
const tts = new GnaniTTS({
  transport: mode === "websocket" ? "websocket" : "sse",
  language: "en-IN",
});
if (mode === "rest") {
  const file = await tts.synthesize("Welcome to Mumbai.", "wav");
  await writeFile("speech.wav", file.data);
} else if (mode === "sse" || mode === "websocket") {
  for await (const bytes of tts.stream("Welcome to Mumbai.")) {
    if (!process.stdout.write(bytes))
      await new Promise<void>((resolve) => process.stdout.once("drain", resolve));
  }
} else {
  const data = await readFile("question.pcm");
  const clip = { data, sampleRate: 16000 } as const;
  if (mode === "transcribe") console.log((await stt.transcribe(clip)).text);
  else if (mode === "listen") {
    const audio = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(data);
        c.close();
      },
    });
    for await (const part of stt.stream(audio, clip)) console.log(part.text);
  } else {
    const agent = new Agent({
      name: "Tutor",
      model: await createGnaniEvonModel(),
      instructions: "Answer in one short sentence.",
    });
    const pipeline = new GnaniVoicePipeline({ agent, stt, tts });
    await writeFile("answer.wav", encodeWav(await pipeline.run(clip)));
  }
}
