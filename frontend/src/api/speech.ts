import apiClient, { API_URL, ApiError, getAuthToken } from "./client";

export interface Voice {
  id: string;
  label: string;
  accent: string;
  gender: string;
}

export interface SpeechConfig {
  enabled: boolean;
  default_voice: string;
  voices: Voice[];
  max_chars: number;
  max_audio_mb: number;
}

export async function getSpeechConfig(): Promise<SpeechConfig> {
  const { data } = await apiClient.get("/speech/config");
  return data;
}

/** Wake the speech host (it sleeps when idle). Failures are irrelevant: the real call will report them. */
export async function warmUpSpeech(): Promise<void> {
  await apiClient.post("/speech/warmup", null, { timeout: 90_000 }).catch(() => {});
}

export async function transcribe(audio: Blob, signal?: AbortSignal): Promise<string> {
  const ext = audio.type.includes("wav") ? "wav" : audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  const form = new FormData();
  form.append("file", audio, `question.${ext}`);
  const { data } = await apiClient.post("/speech/transcribe", form, { signal, timeout: 120_000 });
  return data.text ?? "";
}

/** Uses fetch rather than axios: XHR blob responses break devtools extensions that read every response as text. */
export async function synthesize(text: string, voice: string | undefined, signal?: AbortSignal): Promise<Blob> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/v1/speech/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ text, voice }),
    signal,
  });
  if (!res.ok) {
    let detail = "Couldn't read this aloud.";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(detail, res.status);
  }
  return res.blob();
}
