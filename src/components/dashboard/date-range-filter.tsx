import { useState } from "react";
import { CalendarDays } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dateFilterRange, encodeDateRange, localDateValue, type LocalDateRange } from "@/lib/date-filters";

const PRESETS = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["this-week", "This Week"],
  ["this-month", "This Month"],
] as const;

function dateLabel(value: string): string {
  if (value === "all") return "All Dates";
  const preset = PRESETS.find(([key]) => value === `preset:${key}`);
  if (preset) return preset[1];
  const range = dateFilterRange(value);
  if (!range) return "Choose dates";
  const formatter = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
  if (localDateValue(range.from) === localDateValue(range.to)) return formatter.format(range.from);
  return `${formatter.format(range.from)} – ${formatter.format(range.to)}`;
}

export function DateRangeFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"single" | "range">("single");
  const [pendingRange, setPendingRange] = useState<DateRange | undefined>();
  const selected = dateFilterRange(value);
  const rangeSelection = pendingRange ?? (selected ? { from: selected.from, to: selected.to } : undefined);

  const choosePreset = (next: string) => {
    onChange(next);
    setPendingRange(undefined);
    setOpen(false);
  };

  const commitRange = (range: LocalDateRange) => {
    onChange(encodeDateRange(range));
    setPendingRange(undefined);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={(next) => {
      setOpen(next);
      if (next) setPendingRange(undefined);
    }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label="Filter by date" className="h-9 w-full justify-start gap-1.5 bg-background px-2.5 text-xs font-normal">
          <CalendarDays className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">{dateLabel(value)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto space-y-3 p-3">
        <div className="grid grid-cols-3 gap-1.5">
          {PRESETS.map(([preset, label]) => (
            <Button key={preset} type="button" size="sm" variant={value === `preset:${preset}` ? "secondary" : "ghost"} className="h-7 px-2 text-[11px]" onClick={() => choosePreset(`preset:${preset}`)}>{label}</Button>
          ))}
          <Button type="button" size="sm" variant={value === "all" ? "secondary" : "ghost"} className="h-7 px-2 text-[11px]" onClick={() => choosePreset("all")}>All Dates</Button>
        </div>
        <div className="flex gap-1 rounded-md bg-muted p-1">
          <Button type="button" size="sm" variant={mode === "single" ? "secondary" : "ghost"} className="h-7 flex-1 text-[11px]" onClick={() => { setMode("single"); setPendingRange(undefined); }}>Single date</Button>
          <Button type="button" size="sm" variant={mode === "range" ? "secondary" : "ghost"} className="h-7 flex-1 text-[11px]" onClick={() => { setMode("range"); setPendingRange(rangeSelection); }}>Custom range</Button>
        </div>
        {mode === "single" ? (
          <Calendar
            mode="single"
            selected={selected?.from}
            onSelect={(day) => {
              if (!day) return;
              onChange(localDateValue(day));
              setOpen(false);
            }}
          />
        ) : (
          <Calendar
            mode="range"
            selected={rangeSelection}
            onSelect={(range) => {
              setPendingRange(range);
              if (range?.from && range.to) commitRange({ from: range.from, to: range.to });
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
