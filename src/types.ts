import type { GnaniProvider } from "gnani-ai";
export interface SpeechOptions {
  apiKey?: string;
  /** Alternative to apiKey. The caller owns this client. */
  client?: GnaniProvider;
  timeoutMs?: number;
}
export interface PCMFormat {
  sampleRate: 8000 | 16000 | 44100 | 48000;
  channels?: 1;
  encoding?: "pcm_s16le";
}
export interface AudioClip {
  data: Uint8Array | ArrayBuffer;
  sampleRate: number;
  channels?: 1;
  encoding?: "pcm_s16le";
}
export interface Transcript {
  text: string;
  language?: string;
}
