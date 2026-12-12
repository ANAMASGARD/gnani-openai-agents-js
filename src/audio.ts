import type { AudioClip } from "./types.js";
export function validateFormat(
  { sampleRate, channels = 1, encoding = "pcm_s16le" }: Omit<AudioClip, "data">,
  stream = false,
) {
  if (channels !== 1 || encoding !== "pcm_s16le")
    throw new TypeError("Expected mono little-endian signed PCM16");
  if (
    !(stream ? [8000, 16000, 44100, 48000] : [8000, 16000, 22050, 24000, 44100, 48000]).includes(
      sampleRate,
    )
  )
    throw new RangeError("Unsupported sample rate");
}
export function pcmBytes(clip: AudioClip) {
  validateFormat(clip);
  const pcm = clip.data instanceof ArrayBuffer ? new Uint8Array(clip.data) : clip.data;
  if (!(pcm instanceof Uint8Array) || !pcm.length || pcm.length % 2)
    throw new TypeError("Expected nonempty complete PCM16 samples");
  return pcm;
}
/** Encode mono PCM16 as a standard WAV file. */
export function encodeWav(clip: AudioClip): Uint8Array {
  const data = pcmBytes(clip);
  const file = new Uint8Array(44 + data.length);
  const view = new DataView(file.buffer);
  const tag = (offset: number, value: string) => file.set(new TextEncoder().encode(value), offset);
  tag(0, "RIFF");
  view.setUint32(4, file.length - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, clip.sampleRate, true);
  view.setUint32(28, clip.sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, data.length, true);
  file.set(data, 44);
  return file;
}
