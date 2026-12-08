import { useCallback, useEffect, useRef, useState } from "react";
import { transcribe } from "../api/speech";
import { errorMessage } from "../api/client";
import { player, warmSpeech } from "../lib/speechPlayer";
import { useRecorder, type RecordOptions } from "./useRecorder";

export type VoiceInputPhase = "idle" | "recording" | "transcribing";

export interface ListenResult {
  text: string | null;
  /** Why there is no text: the user cancelled, said nothing, or something failed. */
  reason?: "cancelled" | "silent" | "error";
  error?: string;
}

/** Record a spoken question and turn it into text with the speech service. */
export function useVoiceInput() {
  const { state, levels, level, elapsed, start, stop, cancel: discard } = useRecorder();
  const [transcribing, setTranscribing] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const listen = useCallback(
    async (opts: RecordOptions = {}): Promise<ListenResult> => {
      player.stop();
      warmSpeech();
      let recording;
      try {
        recording = await start(opts);
      } catch (err) {
        return { text: null, reason: "error", error: errorMessage(err) };
      }
      if (!recording) return { text: null, reason: "cancelled" };
      // Hands-free listening gives up on silence; a manual recording is always transcribed.
      if (opts.autoStopOnSilence && !recording.heardSpeech) return { text: null, reason: "silent" };

      const controller = new AbortController();
      abortRef.current = controller;
      setTranscribing(true);
      try {
        const text = (await transcribe(recording.audio, controller.signal)).trim();
        return text ? { text } : { text: null, reason: "silent" };
      } catch (err) {
        if (controller.signal.aborted) return { text: null, reason: "cancelled" };
        return { text: null, reason: "error", error: errorMessage(err, "Couldn't transcribe that. Try again.") };
      } finally {
        abortRef.current = null;
        setTranscribing(false);
      }
    },
    [start],
  );

  const cancel = useCallback(() => {
    discard();
    abortRef.current?.abort();
  }, [discard]);

  const phase: VoiceInputPhase = state === "recording" ? "recording" : transcribing ? "transcribing" : "idle";

  return { phase, levels, level, elapsed, listen, stop, cancel };
}
