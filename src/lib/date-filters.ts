export type LocalDateRange = { from: Date; to: Date };

export type DatePreset = "today" | "yesterday" | "this-week" | "this-month";

export function localDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function localDateFromValue(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function addLocalDays(date: Date, amount: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + amount);
  return next;
}

export function presetDateRange(preset: DatePreset, now = new Date()): LocalDateRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") {
    const yesterday = addLocalDays(today, -1);
    return { from: yesterday, to: yesterday };
  }
  if (preset === "this-month") {
    return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: new Date(today.getFullYear(), today.getMonth() + 1, 0) };
  }
  const mondayOffset = (today.getDay() + 6) % 7;
  const from = addLocalDays(today, -mondayOffset);
  return { from, to: addLocalDays(from, 6) };
}

export function encodeDateRange(range: LocalDateRange): string {
  return `range|${localDateValue(range.from)}|${localDateValue(range.to)}`;
}

export function dateFilterRange(value: string, now = new Date()): LocalDateRange | null {
  if (value === "all") return null;
  if (value.startsWith("preset:")) {
    const preset = value.slice("preset:".length) as DatePreset;
    if (["today", "yesterday", "this-week", "this-month"].includes(preset)) return presetDateRange(preset, now);
    return null;
  }
  if (value.startsWith("range|")) {
    const [, fromValue, toValue] = value.split("|");
    const from = localDateFromValue(fromValue ?? "");
    const to = localDateFromValue(toValue ?? "");
    return from && to ? { from, to } : null;
  }
  const day = localDateFromValue(value);
  return day ? { from: day, to: day } : null;
}

export function matchesDateFilter(recordDate: string, filter: string, now = new Date()): boolean {
  if (filter === "all") return true;
  const range = dateFilterRange(filter, now);
  if (!range) return false;
  const value = recordDate.trim();
  return value >= localDateValue(range.from) && value <= localDateValue(range.to);
}
