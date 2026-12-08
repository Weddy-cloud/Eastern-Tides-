import { describe, expect, it } from "vitest";
import { filterCommands, scoreCommand, uniqueById, type Command } from "../commands";

const cmd = (id: string, group: string, label: string, keywords?: string): Command => ({
  id,
  group,
  label,
  keywords,
  perform: () => {},
});

describe("scoreCommand", () => {
  it("requires every word to match", () => {
    expect(scoreCommand("aws cloud", "AWS 101 · Fundamentals of AWS", "Computer Science")).toBeNull();
    expect(scoreCommand("aws fund", "AWS 101 · Fundamentals of AWS")).not.toBeNull();
  });

  it("ranks label prefixes over word starts over substrings over keywords", () => {
    const prefix = scoreCommand("home", "Home")!;
    const wordStart = scoreCommand("cat", "Course catalogue")!;
    const inside = scoreCommand("alog", "Course catalogue")!;
    const keyword = scoreCommand("dashboard", "Home", "dashboard")!;
    expect(prefix).toBeGreaterThan(wordStart);
    expect(wordStart).toBeGreaterThan(inside);
    expect(inside).toBeGreaterThan(keyword);
  });

  it("treats regex characters in the query literally", () => {
    expect(scoreCommand("c++", "Intro to C++")).not.toBeNull();
    expect(scoreCommand("(", "Profile")).toBeNull();
  });

  it("matches everything on an empty query", () => {
    expect(scoreCommand("  ", "Anything")).toBe(0);
  });
});

describe("filterCommands", () => {
  const commands = [
    cmd("nav:home", "Go to", "Home", "dashboard"),
    cmd("nav:community", "Go to", "Community Q&A"),
    cmd("course:1", "Your courses", "CSC 201 · Data Structures", "computer science"),
    cmd("course:2", "Your courses", "COM 101 · Communication Skills"),
    cmd("action:theme", "Actions", "Switch to dark theme"),
  ];

  it("returns everything unchanged for an empty query", () => {
    expect(filterCommands(commands, "")).toBe(commands);
  });

  it("keeps group order and ranks within a group", () => {
    const ids = filterCommands(commands, "com").map((c) => c.id);
    // "Go to" before "Your courses"; within courses, the label-prefix match (COM 101) wins.
    expect(ids).toEqual(["nav:community", "course:2", "course:1"]);
  });

  it("matches hidden keywords", () => {
    expect(filterCommands(commands, "science").map((c) => c.id)).toEqual(["course:1"]);
  });
});

describe("uniqueById", () => {
  it("keeps the first occurrence", () => {
    const items = [
      { id: "a", n: 1 },
      { id: "b", n: 2 },
      { id: "a", n: 3 },
    ];
    expect(uniqueById(items)).toEqual([
      { id: "a", n: 1 },
      { id: "b", n: 2 },
    ]);
  });
});
