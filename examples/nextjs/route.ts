// app/api/voice/route.ts. Replace the server-to-server check with your session middleware.
import { Agent } from "@openai/agents";
import {
  createGnaniEvonModel,
  encodeWav,
  GnaniSTT,
  GnaniTTS,
  GnaniVoicePipeline,
} from "gnani-openai-agents";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const token = process.env.VOICE_RELAY_TOKEN;
  if (!token || request.headers.get("authorization") !== `Bearer ${token}`)
    return new Response(null, { status: 401 });
  const limit = 16000 * 2 * 30;
  if (!request.body || request.headers.get("content-type") !== "audio/pcm")
    return new Response(null, { status: 415 });
  const buffer = new Uint8Array(limit);
  let offset = 0;
  for await (const chunk of request.body) {
    if (offset + chunk.length > limit) return new Response(null, { status: 413 });
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  if (offset < 3200 || offset % 2) return new Response(null, { status: 400 });
  const agent = new Agent({
    name: "Tutor",
    model: await createGnaniEvonModel(),
    instructions: "Reply in a short sentence.",
  });
  const pipeline = new GnaniVoicePipeline({ agent, stt: new GnaniSTT(), tts: new GnaniTTS() });
  const reply = await pipeline.run(
    { data: buffer.subarray(0, offset), sampleRate: 16000 },
    request.signal,
  );
  return new Response(new Uint8Array(encodeWav(reply)), {
    headers: { "content-type": "audio/wav", "cache-control": "no-store" },
  });
}
