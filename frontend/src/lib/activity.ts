import type { ActivityDay } from "../types/study";

/** Parses YYYY-MM-DD as a local date (new Date("2026-03-01") would be UTC midnight). */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Monday = 0 … Sunday = 6. */
export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/**
 * Lays days out as week columns (Monday first), like a contribution calendar. The first column is
 * padded with nulls so every row is a consistent weekday.
 */
export function calendarWeeks(days: ActivityDay[]): (ActivityDay | null)[][] {
  if (!days.length) return [];
  const cells: (ActivityDay | null)[] = [...Array(weekdayIndex(parseDay(days[0].date))).fill(null), ...days];
  const weeks: (ActivityDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    const week = cells.slice(i, i + 7);
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }
  return weeks;
}

/** 0 (none) to 4 (busy), for shading a day's cell. */
export function activityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}
