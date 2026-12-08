import { Check, Settings2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSpeechConfig, useVoicePrefs } from "../../hooks/useSpeech";
import { player, voicePrefs } from "../../lib/speechPlayer";
import { cn } from "../../lib/utils";
import { IconButton } from "../ui/Button";
import { Select } from "../ui/Field";

const RATES = [0.75, 1, 1.25, 1.5];

/** Voice, speed and auto-read preferences, saved in this browser. */
export default function VoiceSettings({ align = "right" }: { align?: "left" | "right" }) {
  const config = useSpeechConfig();
  const prefs = useVoicePrefs();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!config) return null;
  const voice = prefs.voice && config.voices.some((v) => v.id === prefs.voice) ? prefs.voice : config.default_voice;
  const accents = [...new Set(config.voices.map((v) => v.accent))];

  return (
    <div ref={ref} className="relative">
      <IconButton label="Voice settings" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Settings2 className="h-4 w-4" />
      </IconButton>
      {open && (
        <div
          role="dialog"
          aria-label="Voice settings"
          className={cn(
            "absolute z-30 mt-1 w-72 animate-fade-in rounded-lg border border-line bg-surface p-4 shadow-lg",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          <p className="eyebrow mb-3">Read-aloud voice</p>
          <div className="flex gap-2">
            <Select
              value={voice}
              onChange={(e) => voicePrefs.set({ voice: e.target.value })}
              className="h-8 flex-1 text-xs"
              aria-label="Voice"
            >
              {accents.map((accent) => (
                <optgroup key={accent} label={accent}>
                  {config.voices
                    .filter((v) => v.accent === accent)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} ({v.gender})
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
            <button
              type="button"
              onClick={() => {
                player.unlock();
                const name = config.voices.find((v) => v.id === voice)?.label ?? "your assistant";
                player.speak("voice-preview", `Hi, I'm ${name}. This is how I'll read your answers.`);
              }}
              className="h-8 rounded-md border border-line-strong px-2.5 text-xs hover:bg-paper"
            >
              Preview
            </button>
          </div>

          <p className="eyebrow mt-4 mb-2">Speed</p>
          <div className="grid grid-cols-4 gap-1 rounded-md bg-ink/[0.04] p-1">
            {RATES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => voicePrefs.set({ rate: r })}
                aria-pressed={prefs.rate === r}
                className={cn(
                  "h-7 rounded font-mono text-xs transition-colors",
                  prefs.rate === r ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {r}×
              </button>
            ))}
          </div>

          <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm">
            <span
              className={cn(
                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                prefs.autoRead ? "border-tide bg-tide text-on-accent" : "border-line-strong",
              )}
            >
              {prefs.autoRead && <Check className="h-3 w-3" />}
            </span>
            <input
              type="checkbox"
              className="sr-only"
              checked={prefs.autoRead}
              onChange={(e) => voicePrefs.set({ autoRead: e.target.checked })}
            />
            <span>
              Read new answers aloud
              <span className="block text-xs text-muted">Answers start playing while they're still being written.</span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
