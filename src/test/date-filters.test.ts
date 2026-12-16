import { describe, expect, it } from "vitest";

import { dateFilterRange, encodeDateRange, localDateValue, matchesDateFilter, presetDateRange } from "@/lib/date-filters";

describe("local calendar date filters", () => {
  const now = new Date(2026, 11, 9, 23, 45);

  it("resolves today, yesterday, week, and month in local dates", () => {
    expect(localDateValue(presetDateRange("today", now).from)).toBe("2026-12-09");
    expect(localDateValue(presetDateRange("yesterday", now).from)).toBe("2026-12-08");
    const week = presetDateRange("this-week", now);
    expect([localDateValue(week.from), localDateValue(week.to)]).toEqual(["2026-12-07", "2026-12-13"]);
    const month = presetDateRange("this-month", now);
    expect([localDateValue(month.from), localDateValue(month.to)]).toEqual(["2026-12-01", "2026-12-31"]);
  });

  it("matches single dates and inclusive custom ranges", () => {
    const range = encodeDateRange({ from: new Date(2026, 9, 1), to: new Date(2026, 9, 3) });
    expect(matchesDateFilter("2026-10-01", range, now)).toBe(true);
    expect(matchesDateFilter("2026-10-03", range, now)).toBe(true);
    expect(matchesDateFilter("2026-10-04", range, now)).toBe(false);
    expect(matchesDateFilter("2026-10-02", "2026-10-02", now)).toBe(true);
    expect(dateFilterRange(range, now)).not.toBeNull();
    expect(matchesDateFilter("2026-12-09", "preset:today", now)).toBe(true);
    expect(matchesDateFilter("2026-12-08", "preset:today", now)).toBe(false);
  });
});
