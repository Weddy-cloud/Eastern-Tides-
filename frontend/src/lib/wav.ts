/** 16-bit PCM WAV encoding, the format the speech service produces and transcribes most reliably. */

export const SPEECH_SAMPLE_RATE = 16_000;

export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Convert whatever the browser recorded (webm/opus, ogg, mp4/aac) to 16 kHz mono WAV.
 * Returns null when the browser can't decode its own recording; callers then upload the original.
 */
export async function toSpeechWav(recording: Blob): Promise<Blob | null> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx || typeof OfflineAudioContext === "undefined") return null;
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(await recording.arrayBuffer());
    const length = Math.ceil(decoded.duration * SPEECH_SAMPLE_RATE);
    if (!length) return null;
    const offline = new OfflineAudioContext(1, length, SPEECH_SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const rendered = await offline.startRendering();
    return encodeWav(rendered.getChannelData(0), SPEECH_SAMPLE_RATE);
  } catch {
    return null;
  } finally {
    ctx.close().catch(() => {});
  }
}

let silence: string | null = null;

/** A tiny silent clip, played during a user gesture so later programmatic playback is allowed (iOS). */
export function silentClipUrl(): string {
  silence ??= URL.createObjectURL(encodeWav(new Float32Array(1600), SPEECH_SAMPLE_RATE));
  return silence;
}
