/** Turning Markdown answers into text that sounds natural when read aloud. */

const END = /[.!?:;]$/;

function sentence(line: string): string {
  const t = line.trim();
  if (!t) return "";
  return END.test(t) ? t : `${t}.`;
}

/** Strip Markdown, citations and code so a speech synthesizer reads only the prose. */
export function toSpeakable(md: string): string {
  let s = md.replace(/\r\n?/g, "\n");
  s = s.replace(/```[\s\S]*?(```|$)/g, "\nThere's a code example on screen.\n");
  s = s.replace(/<[^>\n]+>/g, " ");
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  // Citations: [1], [1, 2], [1][3], and the gpt-oss 【1】 form.
  s = s.replace(/\s*(?:\[\d{1,2}(?:\s*[,–-]\s*\d{1,2})*\]|【\d{1,2}】)/g, "");
  s = s.replace(/https?:\/\/\S+/g, "a link");
  s = s.replace(/`([^`]*)`/g, "$1");
  s = s.replace(/(\*\*|__)(.+?)\1/g, "$2");
  s = s.replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,;:!?]|$)/g, "$1$2");
  s = s.replace(/~~(.+?)~~/g, "$1");
  s = s.replace(/\s(?:->|→)\s/g, " to ").replace(/\s(?:<-|←)\s/g, " from ");

  const out: string[] = [];
  for (const raw of s.split("\n")) {
    let line = raw.trim();
    if (!line) continue;
    if (/^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line)) continue; // table divider
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) continue; // horizontal rule
    line = line
      .replace(/^#{1,6}\s+/, "")
      .replace(/^>\s?/, "")
      .replace(/^[-*+]\s+(\[[ xX]\]\s+)?/, "")
      .replace(/^\d{1,3}[.)]\s+/, "");
    if (line.includes("|")) {
      line = line
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean)
        .join(", ");
    }
    line = line.replace(/[*_#]{2,}/g, "").trim();
    if (line) out.push(sentence(line));
  }
  return out.join(" ").replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
}

function splitLong(sentence: string, max: number): string[] {
  if (sentence.length <= max) return [sentence];
  const parts: string[] = [];
  let rest = sentence;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    let cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "));
    if (cut < max * 0.4) cut = window.lastIndexOf(" ");
    if (cut <= 0) cut = max;
    parts.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/**
 * Pack speakable text into chunks for synthesis. Every request to the speech service has a few
 * seconds of fixed latency, so the first chunk is kept short (audio starts sooner) and later
 * chunks are larger (fewer round trips; they are fetched while earlier audio plays).
 */
export function splitForSpeech(text: string, opts: { firstMax?: number; max?: number } = {}): string[] {
  const firstMax = opts.firstMax ?? 220;
  const max = opts.max ?? 700;
  const sentences = (text.match(/[^.!?]+(?:[.!?]+["')\]]*|$)\s*/g) ?? [])
    .map((x) => x.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const s of sentences) {
    const limit = chunks.length === 0 ? firstMax : max;
    for (const piece of splitLong(s, limit)) {
      const lim = chunks.length === 0 ? firstMax : max;
      if (current && current.length + 1 + piece.length > lim) {
        chunks.push(current);
        current = piece;
      } else {
        current = current ? `${current} ${piece}` : piece;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Index just past the last safe place to cut streamed Markdown, or 0 if there is none yet. */
function safeCut(buffer: string): number {
  let cut = 0;
  let inFence = false;
  const re = /```|\n|[A-Za-z)\]"'”%][.!?]["')\]”]*(?:\s*(?:\[\d{1,2}\]|【\d{1,2}】))*\s/g;
  for (let m = re.exec(buffer); m; m = re.exec(buffer)) {
    if (m[0] === "```") inFence = !inFence;
    else if (!inFence) cut = m.index + m[0].length;
  }
  return cut;
}

/**
 * Speak an answer while it is still streaming: feed it token deltas and it emits speakable
 * text whenever whole sentences are available (never splitting inside a code block).
 */
export function createSpeechStream(
  emit: (speakable: string) => void,
  opts: { firstMin?: number; min?: number } = {},
) {
  const firstMin = opts.firstMin ?? 40;
  const min = opts.min ?? 260;
  let buffer = "";
  let emitted = 0;

  const drain = (force: boolean) => {
    const cut = force ? buffer.length : safeCut(buffer);
    if (!cut) return;
    const speakable = toSpeakable(buffer.slice(0, cut));
    if (!force && speakable.length < (emitted === 0 ? firstMin : min)) return;
    buffer = buffer.slice(cut);
    if (speakable) {
      emitted += 1;
      emit(speakable);
    }
  };

  return {
    push(delta: string) {
      buffer += delta;
      drain(false);
    },
    flush() {
      drain(true);
      buffer = "";
    },
  };
}
