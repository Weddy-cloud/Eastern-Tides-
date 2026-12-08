import { describe, expect, it } from "vitest";
import { createSpeechStream, splitForSpeech, toSpeakable } from "../speech";
import { encodeWav } from "../wav";

describe("toSpeakable", () => {
  it("drops citations, emphasis, links and inline code", () => {
    expect(toSpeakable("A **stack** is *LIFO* [1]. See [the docs](https://x.y) and `push()` [2][3].")).toBe(
      "A stack is LIFO. See the docs and push().",
    );
    expect(toSpeakable("Queues are FIFO【4】.")).toBe("Queues are FIFO.");
  });

  it("reads headings and list items as sentences", () => {
    expect(toSpeakable("## Key ideas\n- Push adds\n- Pop removes\n1. First step")).toBe(
      "Key ideas. Push adds. Pop removes. First step.",
    );
  });

  it("replaces code blocks and flattens tables", () => {
    const md = "Example:\n```python\nx = [1]\n```\n| Op | Cost |\n|---|---|\n| push | O(1) |";
    expect(toSpeakable(md)).toBe("Example: There's a code example on screen. Op, Cost. push, O(1).");
  });

  it("keeps snake_case words intact", () => {
    expect(toSpeakable("Call max_heap_size now")).toBe("Call max_heap_size now.");
  });
});

describe("splitForSpeech", () => {
  it("keeps the first chunk short and packs later sentences", () => {
    const text = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
    const chunks = splitForSpeech(text, { firstMax: 60, max: 200 });
    expect(chunks[0].length).toBeLessThanOrEqual(60);
    expect(chunks.slice(1).every((c) => c.length <= 200)).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });

  it("splits a very long sentence at commas or spaces", () => {
    const long = `${"word, ".repeat(100)}end.`;
    const chunks = splitForSpeech(long, { firstMax: 80, max: 120 });
    expect(chunks.every((c) => c.length <= 120)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe(long.replace(/\s+/g, " ").trim());
  });
});

describe("createSpeechStream", () => {
  it("emits whole sentences as tokens arrive and the rest on flush", () => {
    const out: string[] = [];
    const stream = createSpeechStream((t) => out.push(t), { firstMin: 10, min: 60 });
    for (const tok of ["A stack is a ", "LIFO structure [1]", ". Items are pushed ", "and popped", " from the top. Tail"]) {
      stream.push(tok);
    }
    expect(out).toEqual(["A stack is a LIFO structure."]);
    stream.flush();
    expect(out).toEqual(["A stack is a LIFO structure.", "Items are pushed and popped from the top. Tail."]);
  });

  it("never cuts inside an open code fence", () => {
    const out: string[] = [];
    const stream = createSpeechStream((t) => out.push(t), { firstMin: 1, min: 1 });
    stream.push("Here it is.\n```js\nlet a = 1. let b = 2. \n");
    expect(out).toEqual(["Here it is."]);
    stream.push("```\nDone now. ");
    expect(out).toEqual(["Here it is.", "There's a code example on screen. Done now."]);
  });
});

describe("encodeWav", () => {
  it("writes a 16-bit mono PCM header", async () => {
    const blob = encodeWav(new Float32Array([0, 1, -1]), 16000);
    const view = new DataView(await blob.arrayBuffer());
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + 6);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getInt16(46, true)).toBe(32767);
    expect(view.getInt16(48, true)).toBe(-32768);
  });
});
