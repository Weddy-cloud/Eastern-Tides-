import { useCallback, useEffect, useRef, useState } from "react";
import { toSpeechWav } from "../lib/wav";

export type RecorderState = "idle" | "recording";

export interface RecordOptions {
  /** Stop automatically after this much silence following speech (hands-free mode). */
  autoStopOnSilence?: boolean;
}

export interface RecordingResult {
  audio: Blob;
  heardSpeech: boolean;
}

const MAX_MS = 60_000;
const SILENCE_MS = 1_600;
const NO_SPEECH_MS = 8_000;
const TICK_MS = 50;
const HISTORY = 32;
const SILENT_HISTORY: number[] = Array(HISTORY).fill(0);

function micErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone access is blocked. Allow it in your browser's site settings to ask by voice.";
  if (name === "NotFoundError") return "No microphone was found.";
  if (name === "NotReadableError") return "Your microphone is being used by another app.";
  return "Couldn't start the microphone.";
}

function pickMimeType(): string | undefined {
  for (const t of ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"]) {
    if (MediaRecorder.isTypeSupported?.(t)) return t;
  }
  return undefined;
}

/**
 * Records one utterance from the microphone. Exposes a live input level (0–1) for a meter,
 * can stop itself once the speaker goes quiet, and resolves with 16 kHz mono WAV.
 */
export function useRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [levels, setLevels] = useState<number[]>(SILENT_HISTORY);
  const [elapsed, setElapsed] = useState(0);

  const cleanupRef = useRef<(() => void) | null>(null);
  const finishRef = useRef<((keep: boolean) => void) | null>(null);

  useEffect(() => () => cleanupRef.current?.(), []);

  const start = useCallback(async (opts: RecordOptions = {}): Promise<RecordingResult | null> => {
    cleanupRef.current?.();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      throw new Error(micErrorMessage(err));
    }

    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);

    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);

    const startedAt = Date.now();
    let heardSpeech = false;
    let lastLoud = startedAt;
    let floor = 0.01;
    let keep = true;

    const done = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    const finish = (k: boolean) => {
      keep = k;
      if (recorder.state !== "inactive") recorder.stop();
    };
    finishRef.current = finish;

    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      const now = Date.now();
      // Track the room's noise floor during quiet moments so the threshold adapts to it.
      if (!heardSpeech || rms < floor * 2) floor = floor * 0.95 + Math.min(rms, 0.05) * 0.05;
      const threshold = Math.max(0.015, floor * 3);
      if (rms > threshold) {
        lastLoud = now;
        if (now - startedAt > 150) heardSpeech = true;
      }
      const level = Math.min(1, rms * 8);
      setLevels((h) => [...h.slice(1 - HISTORY), level]);
      setElapsed(now - startedAt);
      if (now - startedAt > MAX_MS) finish(true);
      else if (opts.autoStopOnSilence) {
        if (heardSpeech && now - lastLoud > SILENCE_MS) finish(true);
        else if (!heardSpeech && now - startedAt > NO_SPEECH_MS) finish(true);
      }
    }, TICK_MS);

    const cleanup = () => {
      window.clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
      finishRef.current = null;
      cleanupRef.current = null;
      setState("idle");
      setLevels(SILENT_HISTORY);
      setElapsed(0);
    };
    cleanupRef.current = () => {
      finish(false);
      cleanup();
    };

    recorder.start(250);
    setState("recording");
    await done;
    cleanup();

    if (!keep || !parts.length) return null;
    const raw = new Blob(parts, { type: recorder.mimeType || mimeType || "audio/webm" });
    const wav = await toSpeechWav(raw);
    return { audio: wav ?? raw, heardSpeech };
  }, []);

  /** Stop and keep the recording (the `start` promise resolves with it). */
  const stop = useCallback(() => finishRef.current?.(true), []);
  /** Stop and throw the recording away (the `start` promise resolves with null). */
  const cancel = useCallback(() => finishRef.current?.(false), []);

  /** Recent input levels (0–1), oldest first; the last one is the current level. */
  return { state, levels, level: levels[levels.length - 1], elapsed, start, stop, cancel };
}
