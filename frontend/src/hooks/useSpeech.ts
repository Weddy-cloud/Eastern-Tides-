import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { getSpeechConfig } from "../api/speech";
import { player, voicePrefs } from "../lib/speechPlayer";

export function useSpeechPlayer() {
  return useSyncExternalStore(player.subscribe, player.getSnapshot);
}

export function useVoicePrefs() {
  return useSyncExternalStore(voicePrefs.subscribe, voicePrefs.get);
}

/** Voice features are on when the API has a speech service configured. */
export function useSpeechConfig() {
  const { data } = useQuery({
    queryKey: ["speech-config"],
    queryFn: getSpeechConfig,
    staleTime: Infinity,
    retry: 1,
  });
  return data?.enabled ? data : null;
}

export function canRecord(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof window !== "undefined" &&
    typeof window.MediaRecorder !== "undefined"
  );
}
