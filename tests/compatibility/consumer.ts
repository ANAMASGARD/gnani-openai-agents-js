import { Agent } from "@openai/agents";
import {
  createGnaniEvonModel,
  GnaniSTT,
  GnaniTTS,
  GnaniVoicePipeline,
  type SpeechFile,
  type VoiceResult,
} from "gnani-openai-agents";

async function checkTypes() {
  const apiKey = "offline";
  const stt = new GnaniSTT({ apiKey, options: { language_code: "hi-IN" } });
  const tts = new GnaniTTS({ apiKey, transport: "sse" });
  const model = await createGnaniEvonModel({ apiKey });
  const voice = new GnaniVoicePipeline({ agent: new Agent({ name: "test", model }), stt, tts });
  if (tts.sampleRate !== 24000) throw new Error("Unexpected default sample rate");
  const preCancelled = AbortSignal.abort();
  try {
    const reply: VoiceResult = await voice.run(
      { data: new Uint8Array(3200), sampleRate: 16000 },
      preCancelled,
    );
    const file: SpeechFile<"wav"> = await tts.synthesize(reply.text, "wav", preCancelled);
    // @ts-expect-error The return type must preserve the requested format.
    const other: SpeechFile<"ogg"> = file;
    throw new Error(`Unexpected returned format ${other.format}`);
  } catch (error) {
    if (error !== preCancelled.reason) throw error;
  }
}
void checkTypes();
