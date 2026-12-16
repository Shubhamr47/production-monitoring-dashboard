import { beforeEach, describe, expect, it } from "vitest";

import { historical120TOeePercent } from "@/lib/oee";
import { encodeDateRange } from "@/lib/date-filters";
import {
  aggregateFilteredOee,
  filteredOeePercent,
  oeeSliceKey,
  type OeeDieIdle,
  type OeeSliceInput,
} from "@/lib/oee-slices";
import { filterProductionRecords, type DashboardFilters, type ProductionRecord } from "@/lib/production-data";
import {
  OEE_SLICES_STORAGE_KEY,
  removeOeeSlice,
  sanitizeDieIdle,
  saveOeeSlice,
} from "@/lib/workbook-entry-store";

const ALL_FILTERS: DashboardFilters = { date: "all", shift: "all", machine: "all", part: "all" };

function record(overrides: Partial<ProductionRecord> & Pick<ProductionRecord, "id" | "date" | "machineId" | "shift" | "part" | "actual">): ProductionRecord {
  return {
    time: "08:00-09:00",
    machine: overrides.machineId,
    operator: "Operator",
    target: 100,
    goodShots: 1,
    offShots: 0,
    operatorRejections: 0,
    qaRejections: 0,
    source: "manual",
    estimatedDowntimeMinutes: 500,
    rejectedShots: 9,
    reworkQuantity: 0,
    ncQuantity: 0,
    ...overrides,
  };
}

function slice(
  date: string,
  machineId: string,
  shift: string,
  itemCode: string,
  overrides: Partial<OeeSliceInput> = {},
): OeeSliceInput {
  return {
    id: oeeSliceKey(date, machineId, shift, itemCode),
    date,
    machineId,
    shift,
    itemCode,
    availableMinutes: 60,
    idleMinutes: 0,
    pdcRejections: 0,
    fiRejections: 0,
    reworkNc: 0,
    qcRejections: 0,
    mcRejections: 0,
    shortage: 0,
    ...overrides,
  };
}

const records: ProductionRecord[] = [
  record({ id: "a1", date: "2026-10-01", machineId: "120t", shift: "Shift A", part: "2203 (Yoke)", itemCode: "2203", actual: 80, productionShots: 100, goodShots: 90, hourlyTarget: 60 }),
  record({ id: "a2", date: "2026-10-01", machineId: "120t", shift: "A", part: "2203 (Yoke)", itemCode: "2203", actual: 70, productionShots: 50, goodShots: 40, hourlyTarget: 60 }),
  record({ id: "b1", date: "2026-10-01", machineId: "120t", shift: "Shift B", part: "1291 (Ring)", itemCode: "1291", actual: 80, productionShots: 80, goodShots: 10, hourlyTarget: 120 }),
  record({ id: "c1", date: "2026-10-02", machineId: "150t", shift: "Shift A", part: "2203 (Cover)", itemCode: "2203", actual: 40, productionShots: 40, goodShots: 10, hourlyTarget: 60 }),
];

const slices = [
  slice("2026-10-01", "120t", "Shift A", "2203", { availableMinutes: 120 }),
  slice("2026-10-01", "120t", "Shift B", "1291"),
  slice("2026-10-02", "150t", "Shift A", "2203"),
];

function filtered(filters: Partial<DashboardFilters>) {
  return aggregateFilteredOee(filterProductionRecords(records, { ...ALL_FILTERS, ...filters }), slices, []);
}

describe("filter OEE", () => {
  it("keeps the historical 120T workbook total separate", () => {
    expect(historical120TOeePercent()).toBe("78.89%");
    expect(filtered({}).oee).not.toBeCloseTo(0.7889444950715975, 4);
  });

  it("uses production shots, not Actual/OK shots, and does not double-count the group", () => {
    const result = filtered({ date: "2026-10-01", shift: "Shift A", machine: "120t", part: "2203 (Yoke)" });
    expect(result.status).toBe("complete");
    expect(result.productionShots).toBe(150);
    expect(result.availableMinutes).toBe(120);
    expect(result.idleMinutes).toBe(0);
    expect(result.standardShots).toBe(120);
    expect(result.quality).toBe(1);
  });

  it("sums each group's standard shots instead of summing hourly targets", () => {
    const result = filtered({});
    expect(result.status).toBe("complete");
    expect(result.groups).toBe(3);
    expect(result.productionShots).toBe(270);
    expect(result.standardShots).toBe(300);
    expect(result.availableMinutes).toBe(240);
    expect(result.workedMinutes).toBe(240);
    expect(result.utilisation).toBe(1);
    expect(result.performance).toBeCloseTo(270 / 300, 12);
    expect(result.quality).toBe(1);
    expect(result.oee).toBeCloseTo(0.9, 12);
  });

  it("follows each filter on its own and the filters together", () => {
    expect(filtered({ date: "2026-10-01" }).groups).toBe(2);
    expect(filtered({ date: "2026-10-01" }).productionShots).toBe(230);
    expect(filtered({ shift: "B" }).productionShots).toBe(80);
    expect(filtered({ machine: "150t" }).productionShots).toBe(40);
    expect(filtered({ part: "1291 (Ring)" }).groups).toBe(1);
    expect(filtered({ part: "1291 (Ring)" }).oee).toBeCloseTo(80 / 120, 12);
    const combined = filtered({ date: "2026-10-02", shift: "Shift A", machine: "150t", part: "2203 (Cover)" });
    expect(combined.groups).toBe(1);
    expect(combined.oee).toBeCloseTo(40 / 60, 12);
    expect(filtered({}).groups).toBe(3);
  });

  it("applies calendar date ranges to filtered OEE and combined filters", () => {
    const date = encodeDateRange({ from: new Date(2026, 9, 1), to: new Date(2026, 9, 2) });
    const ranged = filtered({ date });
    expect(ranged.productionShots).toBe(270);
    expect(ranged.groups).toBe(3);
    const combined = filtered({ date, shift: "Shift A", machine: "150t", part: "2203 (Cover)" });
    expect(combined.groups).toBe(1);
    expect(combined.productionShots).toBe(40);
  });

  it("stays incomplete until every group in the filter has its inputs", () => {
    const partial = slices.map((item) => item.itemCode === "1291" ? { ...item, pdcRejections: null } : item);
    const overall = aggregateFilteredOee(records, partial, []);
    expect(overall.status).toBe("incomplete");
    expect(overall.oee).toBeNull();
    expect(overall.missing).toContain("rejection at PDC");
    expect(overall.completeGroups).toBe(2);

    const onlyReady = aggregateFilteredOee(records.filter((item) => item.itemCode === "2203" && item.machineId === "150t"), partial, []);
    expect(onlyReady.status).toBe("complete");
    expect(onlyReady.oee).toBeCloseTo(40 / 60, 12);
  });

  it("treats an explicit zero as entered and a blank rejection as missing", () => {
    const [first] = records;
    expect(first).toBeDefined();
    const ready = aggregateFilteredOee([first!], [slice("2026-10-01", "120t", "Shift A", "2203", { pdcRejections: 0 })], []);
    expect(ready.status).toBe("complete");
    const blank = aggregateFilteredOee([first!], [slice("2026-10-01", "120t", "Shift A", "2203", { shortage: null })], []);
    expect(blank.status).toBe("incomplete");
    expect(blank.missing).toContain("OEE shortage");
  });

  it("uses die-wise minutes only for the same key when measured idle is blank", () => {
    const [first] = records;
    const open = slice("2026-10-01", "120t", "Shift A", "2203", { idleMinutes: null });
    const matching: OeeDieIdle = { date: "2026-10-01", machineId: "120t", shift: "A", itemCode: "2203", minutes: 10 };
    const other: OeeDieIdle = { date: "2026-10-01", machineId: "120t", shift: "Shift B", itemCode: "1291", minutes: 99 };
    const undated: OeeDieIdle = { date: "", machineId: "120t", shift: "Shift A", itemCode: "2203", minutes: 40 };
    const filled = aggregateFilteredOee([first!], [open], [matching, other, undated]);
    expect(filled.status).toBe("complete");
    expect(filled.idleMinutes).toBe(10);
    expect(filled.workedMinutes).toBe(50);
    expect(filled.standardShots).toBe(50);

    const typed = aggregateFilteredOee([first!], [slice("2026-10-01", "120t", "Shift A", "2203", { idleMinutes: 4 })], [matching]);
    expect(typed.idleMinutes).toBe(4);
  });

  it("does not invent an item code, hourly target, or production quantity", () => {
    const unknown = record({
      id: "u1",
      date: "2026-10-03",
      machineId: "120t",
      shift: "Shift A",
      part: "UNKNOWN PART XYZ",
      actual: 20,
    });
    const missingItem = aggregateFilteredOee([unknown], [slice("2026-10-03", "120t", "Shift A", "UNKNOWN PART XYZ")], []);
    expect(missingItem.status).toBe("incomplete");
    expect(missingItem.missing).toContain("item code");
    expect(missingItem.oee).toBeNull();

    const conflict = aggregateFilteredOee(
      [
        record({ id: "h1", date: "2026-10-04", machineId: "120t", shift: "Shift A", part: "2203 (Yoke)", itemCode: "2203", actual: 10, productionShots: 10, hourlyTarget: 60 }),
        record({ id: "h2", date: "2026-10-04", machineId: "120t", shift: "Shift A", part: "2203 (Yoke)", itemCode: "2203", actual: 10, productionShots: 10, hourlyTarget: 80 }),
      ],
      [slice("2026-10-04", "120t", "Shift A", "2203")],
      [],
    );
    expect(conflict.status).toBe("incomplete");
    expect(conflict.missing).toContain("hourly target");

    expect(aggregateFilteredOee([], slices, []).status).toBe("empty");
  });

  it("calculates quality from production shots minus the entered rejection shots", () => {
    const result = aggregateFilteredOee(
      [record({ id: "q1", date: "2026-10-05", machineId: "120t", shift: "Shift A", part: "2203 (Yoke)", itemCode: "2203", actual: 80, productionShots: 50, goodShots: 1, hourlyTarget: 60 })],
      [slice("2026-10-05", "120t", "Shift A", "2203", { pdcRejections: 5 })],
      [],
    );
    expect(result.productionShots).toBe(50);
    expect(result.overallRejections).toBe(5);
    expect(result.quality).toBeCloseTo(45 / 50, 12);
    expect(result.performance).toBeCloseTo(50 / 60, 12);
    expect(result.oee).toBeCloseTo(0.75, 12);
  });

  it("uses Total NC rework shots only, excluding separate NC quantity", () => {
    const source = record({ id: "auto-rework", date: "2026-10-06", machineId: "120t", shift: "Shift A", part: "2203", itemCode: "2203", actual: 30, productionShots: 30, hourlyTarget: 60, reworkQuantity: 2, ncQuantity: 3 });
    const result = aggregateFilteredOee([source], [slice("2026-10-06", "120t", "Shift A", "2203", { reworkNc: null })], []);
    expect(result.overallRejections).toBe(2);
  });

  it("sums Total NC across hourly records once per OEE slice", () => {
    const first = record({ id: "hour-1", date: "2026-10-09", machineId: "120t", shift: "Shift A", part: "2203", itemCode: "2203", actual: 20, productionShots: 20, hourlyTarget: 60, reworkQuantity: 2 });
    const second = record({ id: "hour-2", date: "2026-10-09", machineId: "120t", shift: "A", part: "2203", itemCode: "2203", actual: 20, productionShots: 20, hourlyTarget: 60, reworkQuantity: 3 });
    const result = aggregateFilteredOee([first, second], [slice("2026-10-09", "120t", "Shift A", "2203", { reworkNc: null })], []);
    expect(result.groups).toBe(1);
    expect(result.productionShots).toBe(40);
    expect(result.overallRejections).toBe(5);
  });

  it("keeps rework / NC missing when production has no rework quantity", () => {
    const source = record({ id: "no-rework", date: "2026-10-08", machineId: "120t", shift: "Shift A", part: "2203", itemCode: "2203", actual: 30, productionShots: 30, hourlyTarget: 60 });
    delete source.reworkQuantity;
    const result = aggregateFilteredOee([source], [slice("2026-10-08", "120t", "Shift A", "2203", { reworkNc: null })], []);
    expect(result.status).toBe("incomplete");
    expect(result.missing).toContain("rework / NC");
  });

  it("retains raw OEE but asks to verify inputs above 100%", () => {
    const source = record({ id: "over100", date: "2026-10-07", machineId: "120t", shift: "Shift A", part: "2203", itemCode: "2203", actual: 150, productionShots: 150, hourlyTarget: 60 });
    const result = aggregateFilteredOee([source], [slice("2026-10-07", "120t", "Shift A", "2203", { availableMinutes: 60, idleMinutes: 0 })], []);
    expect(result.rawOee).toBe(2.5);
    expect(result.oee).toBe(2.5);
    expect(filteredOeePercent(result)).toBe("Verify OEE inputs");
  });
});

describe("OEE entry storage", () => {
  beforeEach(() => {
    localStorage.removeItem(OEE_SLICES_STORAGE_KEY);
  });

  it("saves, replaces, and removes one entry per date, machine, shift, and item", () => {
    const first = slice("2026-10-01", "120t", "Shift A", "2203", { availableMinutes: 120 });
    saveOeeSlice(first);
    saveOeeSlice(slice("2026-10-01", "120t", "Shift B", "1291"));
    saveOeeSlice(slice("2026-10-01", "120t", "Shift A", "2203", { availableMinutes: 90, idleMinutes: 15 }));

    const stored = JSON.parse(localStorage.getItem(OEE_SLICES_STORAGE_KEY) || "[]") as OeeSliceInput[];
    expect(stored).toHaveLength(2);
    expect(stored.find((item) => item.itemCode === "2203")?.availableMinutes).toBe(90);
    expect(stored.find((item) => item.itemCode === "2203")?.idleMinutes).toBe(15);

    removeOeeSlice(first.id);
    const remaining = JSON.parse(localStorage.getItem(OEE_SLICES_STORAGE_KEY) || "[]") as OeeSliceInput[];
    expect(remaining.map((item) => item.itemCode)).toEqual(["1291"]);
  });

  it("drops die-wise rows that cannot be tied to a date, machine, and shift", () => {
    expect(sanitizeDieIdle([
      { id: "old", itemCode: "1291", idleCode: "1", minutes: 12 },
      { id: "new", date: "2026-10-01", machineId: "120T", shift: "Shift A", itemCode: "1291", idleCode: "1", minutes: 8 },
    ])).toEqual([
      { id: "new", date: "2026-10-01", machineId: "120t", shift: "Shift A", itemCode: "1291", idleCode: "1", minutes: 8 },
    ]);
  });
});
