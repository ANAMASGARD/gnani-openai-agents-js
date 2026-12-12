import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav } from "gnani-openai-agents";
export async function verifyAudio(stream, label, sampleRate = 24000) {
  const chunks = [];
  for await (const chunk of stream) {
    assert.equal(chunk.length % 2, 0);
    chunks.push(chunk);
  }
  const data = Buffer.concat(chunks);
  assert.ok(data.length > 12000 && data.length < 30 * 48000);
  assert.notEqual(data.toString("ascii", 0, 4), "RIFF");
  let energy = 0;
  for (let i = 0; i < data.length; i += 2) energy += data.readInt16LE(i) ** 2;
  assert.ok(Math.sqrt(energy / (data.length / 2)) > 50);
  if (process.env.GNANI_OUTPUT_DIR)
    writeFileSync(
      join(process.env.GNANI_OUTPUT_DIR, `${label}.wav`),
      encodeWav({ data, sampleRate }),
    );
  return data;
}
