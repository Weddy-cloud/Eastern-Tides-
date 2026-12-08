import { describe, expect, it } from "vitest";
import { createSseParser, type SseEvent } from "../sse";

function collect() {
  const events: SseEvent[] = [];
  const parser = createSseParser((e) => events.push(e));
  return { events, parser };
}

describe("createSseParser", () => {
  it("parses named events with JSON data", () => {
    const { events, parser } = collect();
    parser.push('event: token\ndata: {"t":"Hi"}\n\nevent: done\ndata: {"ok":true}\n\n');
    expect(events).toEqual([
      { event: "token", data: '{"t":"Hi"}' },
      { event: "done", data: '{"ok":true}' },
    ]);
  });

  it("reassembles events split across network chunks", () => {
    const { events, parser } = collect();
    const stream = 'event: token\ndata: {"t":"stack"}\n\nevent: token\ndata: {"t":"queue"}\n\n';
    for (const ch of stream) parser.push(ch);
    expect(events.map((e) => JSON.parse(e.data).t)).toEqual(["stack", "queue"]);
  });

  it("handles CRLF line endings, comments, multi-line data and the default event name", () => {
    const { events, parser } = collect();
    parser.push(": keep-alive\r\n\r\ndata: line one\r\ndata: line two\r\n\r\n");
    expect(events).toEqual([{ event: "message", data: "line one\nline two" }]);
  });

  it("flushes a trailing event without a final blank line", () => {
    const { events, parser } = collect();
    parser.push('event: done\ndata: {"x":1}');
    expect(events).toHaveLength(0);
    parser.flush();
    expect(events).toEqual([{ event: "done", data: '{"x":1}' }]);
  });

  it("ignores events with no data", () => {
    const { events, parser } = collect();
    parser.push("event: ping\n\n");
    parser.flush();
    expect(events).toHaveLength(0);
  });
});
