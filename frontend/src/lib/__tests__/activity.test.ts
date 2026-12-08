import { describe, expect, it } from "vitest";
import type { ActivityDay } from "../../types/study";
import { activityLevel, calendarWeeks, parseDay, weekdayIndex } from "../activity";

function days(start: string, count: number): ActivityDay[] {
  const first = parseDay(start);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { date, questions: i, quizzes: 0 };
  });
}

describe("parseDay", () => {
  it("parses as a local date, not UTC midnight", () => {
    const d = parseDay("2026-03-01");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 2, 1]);
  });
});

describe("calendarWeeks", () => {
  it("pads the first week so rows line up with weekdays (Monday first)", () => {
    // 2026-03-04 is a Wednesday.
    expect(weekdayIndex(parseDay("2026-03-04"))).toBe(2);
    const weeks = calendarWeeks(days("2026-03-04", 10));
    expect(weeks).toHaveLength(2);
    expect(weeks[0].slice(0, 2)).toEqual([null, null]);
    expect(weeks[0][2]?.date).toBe("2026-03-04");
    // Ten days end on Friday 13 March; the weekend cells after it are padding.
    expect(weeks[1][4]?.date).toBe("2026-03-13");
    expect(weeks[1].slice(5)).toEqual([null, null]);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it("lays out 84 days as 12 or 13 week columns", () => {
    const weeks = calendarWeeks(days("2026-01-05", 84)); // a Monday
    expect(weeks).toHaveLength(12);
    expect(calendarWeeks(days("2026-01-06", 84))).toHaveLength(13);
  });

  it("returns nothing for no days", () => {
    expect(calendarWeeks([])).toEqual([]);
  });
});

describe("activityLevel", () => {
  it("buckets counts into five shades", () => {
    expect([0, 1, 2, 3, 4, 6, 7, 50].map(activityLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  });
});
