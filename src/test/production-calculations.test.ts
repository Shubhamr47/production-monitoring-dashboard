import fs from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

import { authenticateDemo, DEMO_ACCOUNTS, DEMO_SESSION_STORAGE_KEY, pageAllowed, permissionsForRole, readDemoSession, redirectTargetForSession, writeDemoSession } from "@/lib/demo-access";
import { DEMO_IDLE_CODES, idleReasonForCode } from "@/lib/idle-codes";
import { ITEM_MASTER, ITEM_MASTER_ISSUES, matchItem } from "@/lib/item-master";
import { rejectionReasonLabel, rejectionReasonsForMachine } from "@/lib/rejection-reasons";
import {
  aggregateRejectionReasons,
  assertStorableRecord,
  buildClientWorkbook,
  calculatedRejectionShots,
  calculateDisposition,
  calculateKPIs,
  hasStoredRejection,
  calculateMachineMetrics,
  calculateProductionFigures,
  demoMachines,
  demoProductionRecords,
  estimateDowntimeMinutes,
  formatIdleHours,
  filterProductionRecords,
  getRecordIdentity,
  inferImportMapping,
  hourSlotsForShift,
  knownShiftSupervisors,
  normalizeShift,
  operatorQaFieldsForSave,
  parseWorkbook,
  chartHourAxisProps,
  chartHourLabel,
  groupRecordsByChartHour,
  plantSlotOrder,
  plungerLifeByRecordId,
  productionRecordExportRows,
  reasonCodeForSheetHeader,
  rejectionCount,
  rejectionFieldsForSave,
  rejectionPercent,
  recordProductionQuantity,
  summedActualPlusNC,
  summedShiftMachineCounters,
  shiftItemTotals,
  shiftShotBalances,
  summedShiftShortage,
  validateImportedRows,
  type DowntimeEvent,
  type ProductionRecord,
} from "@/lib/production-data";
import { productionService } from "@/services/production-service";

describe("Production Calculations & OEE Verification", () => {
  const sampleRecords: ProductionRecord[] = [
    {
      id: "r1",
      date: "2026-11-23",
      time: "06:00",
      machineId: "120t",
      machine: "120T",
      operator: "Dhruv Patel",
      part: "HPDC-PH-101",
      shift: "Shift A",
      target: 2000,
      actual: 1800,
      goodShots: 1750,
      offShots: 0,
      operatorRejections: 30,
      qaRejections: 20,
      source: "manual",
    },
    {
      id: "r2",
      date: "2026-11-23",
      time: "08:00",
      machineId: "120t",
      machine: "120T",
      operator: "Dhruv Patel",
      part: "HPDC-PH-101",
      shift: "Shift A",
      target: 2000,
      actual: 1900,
      goodShots: 1850,
      offShots: 0,
      operatorRejections: 30,
      qaRejections: 20,
      source: "manual",
    },
  ];

  const sampleDowntime: DowntimeEvent[] = [
    {
      id: "dt1",
      date: "2026-11-23",
      time: "07:00",
      shift: "Shift A",
      machineId: "120t",
      machine: "120T",
      reason: "Die Setup",
      duration: 60,
      note: "Routine tooling adjustment",
    },
  ];

  it("calculates production totals and achievement accurately", () => {
    const kpis = calculateKPIs(sampleRecords, sampleDowntime);

    expect(kpis.totalProduction).toBe(3700);
    expect(kpis.productionTarget).toBe(4000);
    expect(kpis.goodShots).toBe(3600);
    expect(kpis.totalRejections).toBe(100);
    expect(kpis.achievementPct).toBe(92.5); // (3700 / 4000) * 100
    expect(kpis.rejectionRate).toBe(2.7); // (100 / 3700) * 100 = 2.702%
  });

  it("does not report OEE without verified planned time, run time, and ideal cycle time", () => {
    const kpis = calculateKPIs(sampleRecords, sampleDowntime);

    expect(kpis.plannedProductionMinutes).toBeNull();
    expect(kpis.operatingMinutes).toBeNull();
    expect(kpis.availabilityPct).toBe(0);
    expect(kpis.totalDowntimeMinutes).toBe(0);
    expect(kpis.estimatedDowntimeMinutes).toBe(0);
    // Quality = 3600 / 3700 = 97.297...% -> 97.3%
    expect(kpis.qualityPct).toBe(97.3);
    expect(kpis.oeePct).toBe(0);
    expect(kpis.hasSufficientData).toBe(false);
  });

  it("does not turn the 200 production / 180 good / 250 target case into a 9.2% OEE", () => {
    const record = {
      ...sampleRecord(),
      actual: 200,
      productionShots: 200,
      goodShots: 180,
      target: 250,
      rejectedShots: 20,
    };
    const kpis = calculateKPIs([record], []);
    expect(kpis.achievementPct).toBe(80);
    expect(kpis.qualityPct).toBe(90);
    expect(kpis.hasSufficientData).toBe(false);
    expect(kpis.oeePct).toBe(0);
  });

  it("handles zero denominator safely and returns N/A-compatible state", () => {
    const kpis = calculateKPIs([], []);

    expect(kpis.totalProduction).toBe(0);
    expect(kpis.productionTarget).toBe(0);
    expect(kpis.achievementPct).toBe(0);
    expect(kpis.oeePct).toBe(0);
    expect(kpis.hasSufficientData).toBe(false);
  });

  it("calculates machine metrics dynamically for machine cards", () => {
    const machineDef = demoMachines[0];
    if (!machineDef) throw new Error("Demo machine list is empty.");
    const metrics = calculateMachineMetrics(machineDef, sampleRecords, sampleDowntime);

    expect(metrics.actual).toBe(3700);
    expect(metrics.target).toBe(4000);
    expect(metrics.goodShots).toBe(3600);
    expect(metrics.rejections).toBe(100);
    expect(metrics.downtimeMinutes).toBe(0);
    expect(metrics.estimatedDowntimeMinutes).toBe(0);
    expect(metrics.plannedMinutes).toBeNull();
    expect(metrics.operatingMinutes).toBeNull();
    expect(metrics.availabilityPct).toBe(0);
    expect(metrics.hasData).toBe(false);
    expect(metrics.oeePct).toBe(0);
  });
});

describe("Item master and shot calculations", () => {
  it("fills part fields from the item-code workbook", () => {
    const item = matchItem("115");
    expect(item?.itemCode).toBe("115");
    expect(item?.partName).toBe("Cover D01 L-Gr DA M120 50094182");
    expect(item?.hourlyTarget).toBe(100);
    expect(item?.cavity).toBe(2);
    expect(item?.plungerSize).toBe("70X90");
    expect(item?.shotWeight).toBe(1.438);
    expect(item?.castingWeight).toBe(0.318);
    expect(matchItem("116-1")?.itemCode).toBe("116-1");
    expect(ITEM_MASTER.filter((row) => row.itemCode === "2111")).toHaveLength(2);
    expect(ITEM_MASTER.filter((row) => row.itemCode === "")).toHaveLength(2);
    expect(ITEM_MASTER.find((row) => row.itemCode === "122")?.plungerSize).toBe("");
    expect(ITEM_MASTER_ISSUES.duplicates).toHaveLength(6);
    expect(ITEM_MASTER_ISSUES.missingValues.length).toBeGreaterThan(0);
    expect(ITEM_MASTER_ISSUES.castHeavierThanShot.length).toBeGreaterThan(0);
    expect(DEMO_IDLE_CODES).toHaveLength(47);
    expect(idleReasonForCode("4")).toBe("SPARYER SET UP");
    expect(idleReasonForCode("47")).toBe("OTHERS");
    const machineReasons = rejectionReasonsForMachine("120t");
    expect(machineReasons.some((reason) => reason.label === "COLD SHOT")).toBe(true);
    expect(machineReasons.filter((reason) => reason.code.startsWith("OP-"))).toHaveLength(15);
    expect(machineReasons.filter((reason) => reason.code.startsWith("QA-"))).toHaveLength(15);
    expect(rejectionReasonLabel("OP-1.10")).toBe("1.10 GATE UNDER CUT");
    expect(rejectionReasonLabel("QA-2.10")).toBe("2.10 GATE UNDER CUT");
    expect(ITEM_MASTER.some((row) => row.itemCode === "HPDC-PH-101")).toBe(false);
    expect(matchItem("HPDC-PH-101 (Pump Housing)")?.shotWeight).toBe(480);
  });

  it("uses the item target directly instead of multiplying by hours", () => {
    const figures = calculateProductionFigures({
      hourlyTarget: 250,
      hours: 8,
      targetOverride: null,
      productionShots: 1800,
      actualShots: 1750,
      offShots: 20,
      cavity: 2,
      shotWeight: 480,
    });

    expect(figures.target).toBe(250);
    expect(figures.rejectedShots).toBe(50);
    expect(figures.quantity).toBe(3600);
    expect(figures.rejectedQuantity).toBe(100);
    expect(figures.totalShotsAsPerDie).toBe(1820);
    expect(figures.totalShotWeight).toBe(873600);
  });

  it("keeps a manual target override", () => {
    const figures = calculateProductionFigures({
      hourlyTarget: 250,
      hours: 8,
      targetOverride: 1500,
      productionShots: 100,
      actualShots: 90,
      offShots: 0,
      cavity: 1,
      shotWeight: 10,
    });
    expect(figures.target).toBe(1500);
  });

  it("rejects negative values and actual shots above production shots", () => {
    expect(() => assertStorableRecord({ actual: 10, goodShots: 11, offShots: 0, target: 1 })).toThrow(/cannot exceed/);
    expect(() => assertStorableRecord({ actual: 10, goodShots: 4, offShots: -1, target: 1 })).toThrow(/negative/);
  });

  it("uses stored rejected shots instead of an operator/QA split", () => {
    const kpis = calculateKPIs(
      [
        {
          ...sampleRecord(),
          rejectedShots: 40,
          operatorRejections: 0,
          qaRejections: 0,
        },
      ],
      [],
    );
    expect(kpis.totalRejections).toBe(40);
    expect(kpis.operatorRejections).toBe(0);
    expect(kpis.qaRejections).toBe(0);
  });
});

describe("Rejection reasons, sacrifice, and NC", () => {
  it("sums reason quantities without changing rejected shots", () => {
    const shots = calculateProductionFigures({
      hourlyTarget: 100,
      hours: 1,
      targetOverride: null,
      productionShots: 100,
      actualShots: 90,
      offShots: 4,
      cavity: 1,
      shotWeight: 10,
    });
    const disposition = calculateDisposition({
      entries: [
        { quantity: 6 },
        { quantity: 4 },
      ],
      startupOnShot: 2,
      blowHoleCheck: 1,
      proofMachining: 1,
      concentricityCheck: 0,
      reworkQuantity: 3,
      ncQuantity: 2,
      actualShots: 90,
    });

    expect(shots.rejectedShots).toBe(10);
    expect(disposition.reasonRejectionTotal).toBe(10);
    expect(disposition.totalSacrifice).toBe(4);
    expect(disposition.totalNC).toBe(3);
    expect(disposition.actualPlusNC).toBe(93);
    expect(shots.rejectedShots).toBe(10);
  });

  it("aggregates only saved reason rows", () => {
    const rows = aggregateRejectionReasons([
      { rejectionEntries: [{ reasonCode: "BLOW_HOLE", quantity: 2 }, { reasonCode: "CRACK", quantity: 1 }] },
      { rejectionEntries: [{ reasonCode: "BLOW_HOLE", quantity: 3 }] },
      {},
    ]);
    expect(rows).toEqual([
      { reasonCode: "BLOW_HOLE", label: "BLOW HOLE", quantity: 5 },
      { reasonCode: "CRACK", label: "CRACK", quantity: 1 },
    ]);
  });

  it("uses the machine reason list and rejects bad reason rows", () => {
    expect(rejectionReasonsForMachine("120t").some((reason) => reason.label === "COLD SHOT")).toBe(true);
    expect(rejectionReasonsForMachine("120t").some((reason) => reason.label === "DAMAGE")).toBe(true);
    expect(rejectionReasonsForMachine("420t-ii").some((reason) => reason.label === "DAMAGE / CRACK")).toBe(true);
    expect(rejectionReasonsForMachine("420t-ii").some((reason) => reason.label === "DAMAGE")).toBe(false);
    expect(rejectionReasonsForMachine("180t").some((reason) => reason.label === "CRACK")).toBe(false);
    expect(rejectionReasonsForMachine("unknown-press")).toEqual([]);
    expect(() => assertStorableRecord({
      actual: 10,
      goodShots: 8,
      offShots: 0,
      target: 1,
      rejectionEntries: [{ reasonCode: "CRACK", quantity: -1 }],
    })).toThrow(/negative/);
    expect(() => assertStorableRecord({
      actual: 10,
      goodShots: 8,
      offShots: 0,
      target: 1,
      rejectionEntries: [
        { reasonCode: "CRACK", quantity: 1 },
        { reasonCode: "CRACK", quantity: 1 },
      ],
    })).toThrow(/once/);
  });
});

function sampleRecord(): ProductionRecord {
  return {
    id: "calc",
    date: "2026-11-23",
    time: "06:00",
    machineId: "120t",
    machine: "120T",
    operator: "Dhruv Patel",
    part: "HPDC-PH-101 (Pump Housing)",
    shift: "Shift A",
    target: 2000,
    actual: 100,
    goodShots: 60,
    offShots: 5,
    operatorRejections: 24,
    qaRejections: 16,
    source: "manual",
  };
}

describe("Shift labels", () => {
  it("normalizes A and B onto the stored shift names", () => {
    expect(normalizeShift("A")).toBe("Shift A");
    expect(normalizeShift("a")).toBe("Shift A");
    expect(normalizeShift("Shift A")).toBe("Shift A");
    expect(normalizeShift("  shift   a ")).toBe("Shift A");
    expect(normalizeShift("B")).toBe("Shift B");
    expect(normalizeShift("b")).toBe("Shift B");
    expect(normalizeShift("Shift B")).toBe("Shift B");
  });

  it("builds twelve hour slots for each shift and crosses midnight on Shift B", () => {
    const shiftA = hourSlotsForShift("A");
    const shiftB = hourSlotsForShift("Shift B");
    expect(shiftA).toHaveLength(12);
    expect(shiftB).toHaveLength(12);
    expect(shiftA[0]).toEqual({ value: "08:00", label: "08:00–09:00" });
    expect(shiftA[11]).toEqual({ value: "19:00", label: "19:00–20:00" });
    expect(shiftA.map((slot) => slot.value)).not.toContain("06:00");
    expect(shiftB.map((slot) => slot.value)).toEqual([
      "20:00", "21:00", "22:00", "23:00", "00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00", "07:00",
    ]);
    expect(shiftB[3]).toEqual({ value: "23:00", label: "23:00–00:00" });
    expect(shiftB[4]).toEqual({ value: "00:00", label: "00:00–01:00" });
    expect(shiftB[11]).toEqual({ value: "07:00", label: "07:00–08:00" });
    expect(hourSlotsForShift("Other")).toEqual([]);
  });

  it("lists saved and October changeover supervisors without adding blank names", () => {
    const names = knownShiftSupervisors([{ shiftSupervisor: "R. Mehta" }, { shiftSupervisor: "  " }]);
    expect(names).toEqual(expect.arrayContaining(["MANJU", "RAVI", "RAJESH", "SARAVANA", "SURYA", "R. Mehta"]));
    expect(names).not.toContain("");
    expect(names.filter((name) => name === "R. Mehta")).toHaveLength(1);
  });

  it("keeps A and Shift A on the Shift A filter", () => {
    const records = [
      sampleRecord(),
      { ...sampleRecord(), id: "typed-a", shift: "a", time: "08:00" },
      { ...sampleRecord(), id: "typed-b", shift: "b", time: "18:00" },
    ];
    const shiftA = filterProductionRecords(records, { date: "all", shift: "Shift A", machine: "all", part: "all" });
    const shiftB = filterProductionRecords(records, { date: "all", shift: "b", machine: "all", part: "all" });
    expect(shiftA.map((record) => record.id)).toEqual(["calc", "typed-a"]);
    expect(shiftB.map((record) => record.id)).toEqual(["typed-b"]);
  });
});

describe("Shift counter, estimated downtime, and plunger life", () => {
  it("counts one machine counter per shift", () => {
    const balances = shiftShotBalances([
      { ...sampleRecord(), id: "h1", time: "06:00", productionShots: 100, actual: 100, machineCounterShots: 500 },
      { ...sampleRecord(), id: "h2", time: "08:00", productionShots: 80, actual: 80, machineCounterShots: 500 },
      { ...sampleRecord(), id: "other", time: "06:00", shift: "Shift B", productionShots: 40, actual: 40, machineCounterShots: 40 },
    ]);
    const shiftA = balances.find((row) => row.shift === "Shift A");
    const shiftB = balances.find((row) => row.shift === "Shift B");
    expect(shiftA?.productionShots).toBe(180);
    expect(shiftA?.machineCounterShots).toBe(500);
    expect(shiftA?.shortageExcess).toBe(-320);
    expect(shiftB?.shortageExcess).toBe(0);
  });

  it("aggregates a single shift counter once and excludes shifts without counters", () => {
    const singleShift = [
      { ...sampleRecord(), id: "single", time: "16:00", productionShots: 100, machineCounterShots: 125 },
    ];
    expect(summedShiftMachineCounters(singleShift)).toEqual({
      total: 125,
      shiftsWithCounter: 1,
      shiftsWithoutCounter: 0,
    });
    expect(summedShiftShortage(singleShift)).toBe(-25);

    const multipleShifts = [
      { ...sampleRecord(), id: "a-start", time: "06:00", productionShots: 20, machineCounterShots: 300 },
      { ...sampleRecord(), id: "a-end", time: "16:00", productionShots: 30, machineCounterShots: 270 },
      { ...sampleRecord(), id: "b-counter", shift: "Shift B", time: "07:00", productionShots: 60, machineCounterShots: 60 },
      { ...sampleRecord(), id: "b-missing", shift: "Shift C", time: "10:00", productionShots: 40 },
    ];
    expect(summedShiftMachineCounters(multipleShifts)).toEqual({
      total: 330,
      shiftsWithCounter: 2,
      shiftsWithoutCounter: 1,
    });
    expect(summedShiftShortage(multipleShifts)).toBe(-220);
  });

  it("derives No. of Quantity from production shots and cavity and sums Actual + NC once per item-shift group", () => {
    expect(recordProductionQuantity({ ...sampleRecord(), productionShots: 10 })).toBe(20);
    const records: ProductionRecord[] = [
      { ...sampleRecord(), id: "one", itemCode: "A", actualShots: 90, reworkQuantity: 3 },
      { ...sampleRecord(), id: "two", itemCode: "A", actualShots: 40, reworkQuantity: 4 },
      { ...sampleRecord(), id: "other-item", itemCode: "B", actualShots: 15, reworkQuantity: 1 },
    ];
    expect(summedActualPlusNC(records)).toBe(153);
  });

  it("uses the latest Shift B counter after midnight, including 06:00 and 07:00", () => {
    const balances = shiftShotBalances([
      { ...sampleRecord(), id: "b20", shift: "Shift B", time: "20:00", productionShots: 100, actual: 100, machineCounterShots: 100 },
      { ...sampleRecord(), id: "b00", shift: "Shift B", time: "00:00", productionShots: 40, actual: 40, machineCounterShots: 140 },
      { ...sampleRecord(), id: "b06", shift: "Shift B", time: "06:00", productionShots: 30, actual: 30, machineCounterShots: 90 },
      { ...sampleRecord(), id: "b07", shift: "Shift B", time: "07:00", productionShots: 20, actual: 20, machineCounterShots: 180 },
    ]);
    expect(balances[0]?.productionShots).toBe(190);
    expect(balances[0]?.machineCounterShots).toBe(180);
    expect(balances[0]?.shortageExcess).toBe(10);
    expect(plantSlotOrder("06:00", "Shift A")).toBeLessThan(plantSlotOrder("08:00", "Shift A"));
    expect(plantSlotOrder("07:00", "Shift B")).toBeGreaterThan(plantSlotOrder("00:00", "Shift B"));
    expect(plantSlotOrder("07:00", "Shift B")).toBeGreaterThan(plantSlotOrder("23:00", "Shift B"));
    expect(plantSlotOrder("", "Shift B", "07:01/08")).toBeGreaterThan(plantSlotOrder("", "Shift B", "00:01/01"));
    expect(plantSlotOrder("", "Shift A", "19:01/20")).toBeLessThan(plantSlotOrder("", "Shift B", "20:01/21"));
  });

  it("keeps a historical Shift A 06:00 before the later Shift A hours", () => {
    const balances = shiftShotBalances([
      { ...sampleRecord(), id: "start", time: "06:00", productionShots: 100, actual: 100, machineCounterShots: 10 },
      { ...sampleRecord(), id: "end", time: "16:00", productionShots: 50, actual: 50, machineCounterShots: 40 },
    ]);
    expect(balances[0]?.machineCounterShots).toBe(40);
    expect(balances[0]?.shortageExcess).toBe(110);
  });

  it("reads Excel hour order when the time slot is blank", () => {
    const balances = shiftShotBalances([
      { ...sampleRecord(), id: "workbook-120t-8", shift: "Shift B", time: "", hoursEntry: "20:01/21", productionShots: 10, actual: 10, machineCounterShots: 10 },
      { ...sampleRecord(), id: "workbook-120t-100", shift: "Shift B", time: "", hoursEntry: "00:01/01", productionShots: 10, actual: 10, machineCounterShots: 40 },
      { ...sampleRecord(), id: "workbook-120t-30", shift: "Shift B", time: "", hoursEntry: "07:01/08", productionShots: 10, actual: 10, machineCounterShots: 70 },
    ]);
    expect(balances[0]?.machineCounterShots).toBe(70);
    expect(balances[0]?.productionShots).toBe(30);
  });

  it("groups imported hour ranges on charts without inventing a slot", () => {
    const imported = [
      { time: "", shift: "Shift B", hoursEntry: "07:01/08", actual: 1 },
      { time: "", shift: "Shift A", hoursEntry: "08:01/09", actual: 4 },
      { time: "", shift: "Shift A", hoursEntry: "08:01/09", actual: 6 },
      { time: "", shift: "Shift B", hoursEntry: "22;01/23", actual: 2 },
      { time: "", shift: "Shift A", hoursEntry: "19:01/20", actual: 5 },
      { time: "", shift: "Shift B", hoursEntry: "20:01/21", actual: 3 },
      { time: "", shift: "Shift B", hoursEntry: "00:01/01", actual: 8 },
      { time: "", shift: "Shift B", hoursEntry: "23:01/24", actual: 7 },
      { time: "", shift: "Shift A", hoursEntry: "", actual: 99 },
      { time: "", shift: "Shift A", hoursEntry: "2", actual: 99 },
      { time: "", shift: "Shift B", hoursEntry: "23:01/00", actual: 99 },
    ];
    const grouped = groupRecordsByChartHour(imported);
    expect(grouped.map((bucket) => bucket.time)).toEqual([
      "08:01/09",
      "19:01/20",
      "20:01/21",
      "22:01/23",
      "23:01/24",
      "00:01/01",
      "07:01/08",
    ]);
    expect(grouped[0]?.records).toHaveLength(2);
    expect(grouped.reduce((sum, bucket) => sum + bucket.records.reduce((inner, row) => inner + row.actual, 0), 0)).toBe(4 + 6 + 5 + 3 + 2 + 7 + 8 + 1);
    expect(imported.find((row) => row.hoursEntry === "22;01/23")?.hoursEntry).toBe("22;01/23");
    expect(chartHourLabel({ time: "", hoursEntry: "" })).toBeNull();
    expect(chartHourLabel({ time: "", hoursEntry: "2" })).toBeNull();
    expect(chartHourLabel({ time: "", hoursEntry: "23:01/00" })).toBeNull();
    expect(chartHourAxisProps(grouped).angle).toBe(-40);
    expect(chartHourAxisProps([{ time: "08:00" }]).angle).toBeUndefined();
  });

  it("keeps manual and demo time slots in shift order, including midnight", () => {
    const slots = groupRecordsByChartHour([
      { time: "04:00", shift: "Shift B" },
      { time: "00:00", shift: "Shift B" },
      { time: "18:00", shift: "Shift B" },
      { time: "06:00", shift: "Shift A" },
      { time: "16:00", shift: "Shift A" },
      { time: "22:00", shift: "Shift B" },
      { time: "08:00", shift: "Shift A", hoursEntry: "08:01/09" },
    ]);
    expect(slots.map((bucket) => bucket.time)).toEqual(["06:00", "08:00", "16:00", "18:00", "22:00", "00:00", "04:00"]);
    expect(slots[1]?.records[0]?.hoursEntry).toBe("08:01/09");
    const sharedClock = groupRecordsByChartHour([
      { time: "06:00", shift: "Shift B" },
      { time: "06:00", shift: "Shift A" },
    ]);
    expect(sharedClock.map((bucket) => bucket.time)).toEqual(["06:00 Shift A", "06:00 Shift B"]);
  });

  it("totals one date, machine, shift, and item without splitting the shift counter", () => {
    const shared = sampleRecord();
    const records: ProductionRecord[] = [
      {
        ...shared,
        id: "a1",
        time: "06:00",
        itemCode: "115",
        productionShots: 100,
        actual: 100,
        actualShots: 90,
        goodShots: 90,
        rejectedShots: 10,
        offShots: 2,
        reworkQuantity: 3,
        ncQuantity: 8,
        machineCounterShots: 50,
      },
      {
        ...shared,
        id: "a2",
        time: "08:00",
        itemCode: "115",
        productionShots: 40,
        actual: 40,
        actualShots: 40,
        goodShots: 40,
        rejectedShots: 0,
        offShots: 1,
        reworkQuantity: 4,
        ncQuantity: 9,
      },
      {
        ...shared,
        id: "other-item",
        time: "10:00",
        itemCode: "116-1",
        productionShots: 20,
        actual: 20,
        actualShots: 15,
        goodShots: 15,
        rejectedShots: 5,
        offShots: 0,
        reworkQuantity: 1,
        ncQuantity: 6,
        machineCounterShots: 200,
      },
      {
        ...shared,
        id: "shift-b",
        time: "18:00",
        shift: "Shift B",
        itemCode: "115",
        productionShots: 70,
        actual: 70,
        actualShots: 70,
        goodShots: 70,
        rejectedShots: 0,
        offShots: 5,
        reworkQuantity: 2,
      },
      {
        ...shared,
        id: "blank",
        time: "12:00",
        itemCode: "BLANK",
        productionShots: 0,
        actual: 0,
        actualShots: 0,
        goodShots: 0,
        rejectedShots: 0,
        offShots: undefined as unknown as number,
      },
    ];

    const totals = shiftItemTotals(records);
    const item115 = totals.find((row) => row.itemCode === "115" && row.shift === "Shift A");
    const otherItem = totals.find((row) => row.itemCode === "116-1");
    const shiftB = totals.find((row) => row.shift === "Shift B");
    const blank = totals.find((row) => row.itemCode === "BLANK");
    expect(item115).toMatchObject({
      totalProduction: 140,
      totalActual: 130,
      totalRejections: 10,
      rejectionPct: 7.1,
      totalOffShots: 3,
      totalNC: 7,
      actualPlusNC: 137,
    });
    expect(otherItem).toMatchObject({
      totalProduction: 20,
      totalActual: 15,
      totalRejections: 5,
      rejectionPct: 25,
      totalOffShots: 0,
      totalNC: 1,
      actualPlusNC: 16,
    });
    expect(shiftB?.totalProduction).toBe(70);
    expect(blank?.rejectionPct).toBeNull();
    expect(blank?.totalOffShots).toBe(0);
    expect(blank?.totalNC).toBe(0);

    const balances = shiftShotBalances(records);
    const shiftA = balances.find((row) => row.shift === "Shift A");
    expect(shiftA?.productionShots).toBe(160);
    expect(shiftA?.machineCounterShots).toBe(200);
    expect(shiftA?.shortageExcess).toBe(-40);
    expect(balances.filter((row) => row.shift === "Shift A")).toHaveLength(1);

    const itemOnly = records.filter((record) => record.itemCode === "115" && record.shift === "Shift A");
    expect(summedShiftShortage(itemOnly)).toBe(90);
    expect(summedShiftShortage(itemOnly, records)).toBe(-40);
    expect(calculateKPIs(itemOnly, [], records).shiftShortageExcess).toBe(-40);
    const counterOnlyOnOtherItem = records.map((record) => {
      if (record.id !== "a1") return record;
      const copy = { ...record };
      delete copy.machineCounterShots;
      return copy;
    });
    const visibleWithoutCounter = counterOnlyOnOtherItem.filter((record) => record.id === "a1" || record.id === "a2");
    expect(summedShiftShortage(visibleWithoutCounter)).toBeNull();
    expect(summedShiftShortage(visibleWithoutCounter, counterOnlyOnOtherItem)).toBe(-40);
  });

  it("calculates idle minutes from target, production, and off shots", () => {
    expect(estimateDowntimeMinutes({
      hours: 8,
      target: 2000,
      productionShots: 1800,
      offShots: 100,
    })).toBe(3);
    expect(formatIdleHours(0)).toBe("0 min");
    expect(formatIdleHours(30)).toBe("30 min");
    expect(formatIdleHours(60)).toBe("1 hr");
    expect(formatIdleHours(70)).toBe("1 hr 10 min");
    expect(formatIdleHours(90)).toBe("1 hr 30 min");
    expect(formatIdleHours(125)).toBe("2 hrs 5 min");
    expect(formatIdleHours(-70)).toBe("-1 hr 10 min");
    expect(formatIdleHours(59.6)).toBe("1 hr");
    expect(formatIdleHours(Number.NaN)).toBe("—");
    expect(estimateDowntimeMinutes({
      hours: 8,
      target: 100,
      productionShots: 120,
      offShots: 5,
    })).toBe(-15);
    expect(estimateDowntimeMinutes({
      hours: 8,
      target: 100,
      productionShots: 120,
      offShots: 10,
    })).toBe(-18);
    expect(() => assertStorableRecord({
      offShots: 5,
      target: 100,
      actual: 120,
      goodShots: 110,
      estimatedDowntimeMinutes: -15,
    })).not.toThrow();
    expect(() => assertStorableRecord({ estimatedDowntimeMinutes: Number.NaN })).toThrow(/finite/);
    expect(() => assertStorableRecord({ estimatedDowntimeMinutes: Number.POSITIVE_INFINITY })).toThrow(/finite/);
    expect(() => assertStorableRecord({ offShots: -1 })).toThrow(/non-negative/);
    expect(estimateDowntimeMinutes({
      hours: null,
      target: 100,
      productionShots: 10,
      offShots: 0,
    })).toBe(54);
    expect(estimateDowntimeMinutes({
      hours: 0,
      target: 0,
      productionShots: 0,
      offShots: 0,
    })).toBeNull();
    expect(idleReasonForCode("DIE_CHANGE")).toBe("Die Change");
  });

  it("matches filled October workbook shot weight and idle samples", () => {
    const samples = [
      { shotWeight: 0.36, dieShots: 41, totalShotWeight: 14.76, target: 120, production: 41, off: 0, idle: 39.5 },
      { shotWeight: 0.354, dieShots: 25, totalShotWeight: 8.85, target: 150, production: 10, off: 15, idle: 50 },
      { shotWeight: 0.623, dieShots: 100, totalShotWeight: 62.3, target: 150, production: 100, off: 0, idle: 20 },
      { shotWeight: 0.823, dieShots: 111, totalShotWeight: 91.353, target: 120, production: 109, off: 2, idle: 4.5 },
      { shotWeight: 1.139, dieShots: 72, totalShotWeight: 82.008, target: 100, production: 70, off: 2, idle: 16.8 },
      { shotWeight: 0.965, dieShots: 81, totalShotWeight: 78.165, target: 100, production: 78, off: 3, idle: 11.4 },
      { shotWeight: 7.218, dieShots: 10, totalShotWeight: 72.18, target: 25, production: 5, off: 5, idle: 36 },
    ];
    for (const sample of samples) {
      const figures = calculateProductionFigures({
        hourlyTarget: sample.target,
        hours: 1,
        targetOverride: null,
        productionShots: sample.production,
        actualShots: sample.production,
        offShots: sample.off,
        cavity: 1,
        shotWeight: sample.shotWeight,
      });
      expect(figures.totalShotsAsPerDie).toBe(sample.dieShots);
      expect(figures.totalShotWeight).toBe(sample.totalShotWeight);
      expect(estimateDowntimeMinutes({
        hours: 99,
        target: sample.target,
        productionShots: sample.production,
        offShots: sample.off,
      })).toBe(sample.idle);
    }
    expect(estimateDowntimeMinutes({
      hours: 1,
      target: 25,
      productionShots: 25,
      offShots: 0,
    })).toBe(0);
  });

  it("adds the manual opening balance and does not reset when the plunger is marked changed", () => {
    const records = [
      { ...sampleRecord(), id: "a", date: "2026-11-21", productionShots: 100, actual: 100, offShots: 0, plungerOpeningBalance: 1000 },
      { ...sampleRecord(), id: "b", date: "2026-11-22", productionShots: 40, actual: 40, offShots: 10, plungerChanged: true },
      { ...sampleRecord(), id: "c", date: "2026-11-23", productionShots: 20, actual: 20, offShots: 0, plungerOpeningBalance: 5000 },
    ];
    const life = plungerLifeByRecordId(records);
    expect(life.get("a")).toBe(1100);
    expect(life.get("b")).toBe(1150);
    expect(life.get("c")).toBe(5020);

    const withoutLaterOpening = plungerLifeByRecordId(records.filter((record) => record.id !== "c"));
    expect(withoutLaterOpening.get("a")).toBe(1100);
    expect(withoutLaterOpening.get("b")).toBe(1150);

    const afterDelete = plungerLifeByRecordId(records.filter((record) => record.id !== "c" && record.id !== "b"));
    expect(afterDelete.get("a")).toBe(1100);

    const sameDay = [
      { ...sampleRecord(), id: "day-a", date: "2026-12-02", shift: "Shift A", time: "08:00", productionShots: 10, actual: 10, offShots: 0, plungerOpeningBalance: 1000 },
      { ...sampleRecord(), id: "day-b20", date: "2026-12-02", shift: "Shift B", time: "20:00", productionShots: 5, actual: 5, offShots: 0 },
      { ...sampleRecord(), id: "day-b00", date: "2026-12-02", shift: "Shift B", time: "00:00", productionShots: 5, actual: 5, offShots: 0 },
      { ...sampleRecord(), id: "day-b07", date: "2026-12-02", shift: "Shift B", time: "07:00", productionShots: 5, actual: 5, offShots: 0 },
    ];
    const dayLife = plungerLifeByRecordId(sameDay);
    expect(dayLife.get("day-a")).toBe(1010);
    expect(dayLife.get("day-b20")).toBe(1015);
    expect(dayLife.get("day-b00")).toBe(1020);
    expect(dayLife.get("day-b07")).toBe(1025);

    const fromExcelHours = plungerLifeByRecordId([
      { ...sampleRecord(), id: "workbook-120t-8", date: "2026-12-03", shift: "Shift B", time: "", hoursEntry: "20:01/21", productionShots: 4, actual: 4, offShots: 0, plungerOpeningBalance: 50 },
      { ...sampleRecord(), id: "workbook-120t-100", date: "2026-12-03", shift: "Shift B", time: "", hoursEntry: "00:01/01", productionShots: 2, actual: 2, offShots: 0 },
      { ...sampleRecord(), id: "workbook-120t-30", date: "2026-12-03", shift: "Shift B", time: "", hoursEntry: "07:01/08", productionShots: 1, actual: 1, offShots: 0 },
    ]);
    expect(fromExcelHours.get("workbook-120t-8")).toBe(54);
    expect(fromExcelHours.get("workbook-120t-100")).toBe(56);
    expect(fromExcelHours.get("workbook-120t-30")).toBe(57);
  });

  it("recalculates a manual rejection and keeps imported, demo, and blank values", () => {
    const recorded = { ...sampleRecord(), productionShots: 10, actual: 10, actualShots: 0, goodShots: 0, rejectedShots: 0 };
    expect(calculatedRejectionShots(recorded)).toBe(10);
    expect(rejectionFieldsForSave(recorded, 10)).toEqual({ rejectedShots: 10 });
    expect(rejectionFieldsForSave({ ...recorded, source: "imported" }, 10)).toEqual({});
    expect(rejectionFieldsForSave({ ...recorded, source: "demo" }, 10)).toEqual({});
    expect(rejectionFieldsForSave({ operatorRejections: 29, qaRejections: 19 }, 84)).toEqual({});
    expect(rejectionFieldsForSave(null, 4)).toEqual({ rejectedShots: 4, operatorRejections: 0, qaRejections: 0 });
    expect(operatorQaFieldsForSave(null, { operatorRejections: 0, qaRejections: 0 })).toEqual({ operatorRejections: 0, qaRejections: 0 });
    expect(operatorQaFieldsForSave({}, {})).toEqual({});
    expect(operatorQaFieldsForSave({ operatorRejections: 29, qaRejections: 19 }, {})).toEqual({
      operatorRejections: 29,
      qaRejections: 19,
    });
  });

  it("writes the eight Excel totals once per group and leaves them out of a re-import", async () => {
    const shared = sampleRecord();
    const records: ProductionRecord[] = [
      {
        ...shared,
        id: "h1",
        time: "06:00",
        itemCode: "115",
        productionShots: 100,
        actual: 100,
        actualShots: 90,
        goodShots: 90,
        rejectedShots: 10,
        offShots: 2,
        reworkQuantity: 3,
        machineCounterShots: 50,
      },
      {
        ...shared,
        id: "h2",
        time: "08:00",
        itemCode: "115",
        productionShots: 40,
        actual: 40,
        actualShots: 40,
        goodShots: 40,
        rejectedShots: 0,
        offShots: 1,
        reworkQuantity: 4,
      },
      {
        ...shared,
        id: "h3",
        time: "10:00",
        itemCode: "116-1",
        productionShots: 20,
        actual: 20,
        actualShots: 15,
        goodShots: 15,
        rejectedShots: 5,
        offShots: 0,
        reworkQuantity: 1,
        machineCounterShots: 200,
      },
    ];
    const grid = sheetGrid(await buildClientWorkbook(records), "120T");
    const headers = grid[2] ?? [];
    const productionColumn = columnIndex(headers, "PROD SHOT");
    const data = grid.slice(4);
    const row = (shots: number) => data.find((line) => line[productionColumn] === shots);
    expect(row(100)?.[columnIndex(headers, "TOTAL SHOTS PRODUCED")]).toBe("");
    expect(row(100)?.[columnIndex(headers, "SHORTAGE / EXCESS")]).toBe("");
    expect(row(40)?.[columnIndex(headers, "TOTAL SHOTS PRODUCED")]).toBe(140);
    expect(row(40)?.[columnIndex(headers, "ACTUAL")]).toBe(130);
    expect(row(40)?.[columnIndex(headers, "TOTAL REJ")]).toBe(10);
    expect(row(40)?.[columnIndex(headers, "REJ  %")]).toBe(7.1);
    expect(row(40)?.[columnIndex(headers, "TOTAL OFF SHOTS")]).toBe(3);
    expect(row(40)?.[columnIndex(headers, "TOTAL NO OF NC")]).toBe(7);
    expect(row(40)?.[columnIndex(headers, "ACTUAL+NC")]).toBe(137);
    expect(row(40)?.[columnIndex(headers, "SHORTAGE / EXCESS")]).toBe("");
    expect(row(20)?.[columnIndex(headers, "TOTAL SHOTS PRODUCED")]).toBe(20);
    expect(row(20)?.[columnIndex(headers, "SHORTAGE / EXCESS")]).toBe(-40);

    const visible = records.filter((record) => record.itemCode === "115");
    const filtered = sheetGrid(await buildClientWorkbook(records, visible), "120T");
    const filteredHeaders = filtered[2] ?? [];
    const filteredRows = filtered.slice(4);
    const shortageValues = filteredRows
      .map((line) => line[columnIndex(filteredHeaders, "SHORTAGE / EXCESS")])
      .filter((value) => value !== "");
    expect(shortageValues).toEqual([-40]);
    expect(filteredRows.find((line) => line[columnIndex(filteredHeaders, "PROD SHOT")] === 100)?.[columnIndex(filteredHeaders, "TOTAL SHOTS PRODUCED")]).toBe("");

    const parsed = await parseWorkbook(await buildClientWorkbook(records));
    const sheet = parsed.sheets.find((item) => item.sheetName === "120T");
    if (!sheet) throw new Error("120T export was not recognized.");
    const mapping = inferImportMapping(sheet.headers);
    expect(mapping.actual).toBe(sheet.headers.findIndex((header) => header.trim() === "PROD SHOT"));
    expect(mapping.goodShots).toBe(sheet.headers.findIndex((header) => header.trim() === "OKSHOT"));
    expect(mapping.goodShots).not.toBe(sheet.headers.findIndex((header) => header.trim() === "ACTUAL"));
    const result = validateImportedRows(sheet.rows, mapping, {
      defaultMachine: "120T",
      sheetName: "120T",
      headerRowNumber: sheet.headerRowIndex + 1,
      headers: sheet.headers,
    });
    expect(result.issues).toEqual([]);
    expect(result.valid).toHaveLength(3);
    expect(sum(result.valid, (record) => record.productionShots ?? record.actual)).toBe(160);
    expect(sum(result.valid, (record) => record.actualShots ?? record.goodShots ?? 0)).toBe(145);
    expect(sum(result.valid, (record) => record.rejectedShots ?? 0)).toBe(15);
    expect(result.valid.find((record) => record.productionShots === 40)?.rejectedShots).toBe(0);
  });

  it("keeps record permissions configurable by demo role", () => {
    expect(permissionsForRole("supervisor")).toMatchObject({
      addRecords: true,
      editRecords: false,
      deleteRecords: false,
      importRecords: true,
      exportRecords: false,
    });
    expect(permissionsForRole("manager")).toMatchObject({
      addRecords: false,
      editRecords: true,
      deleteRecords: false,
      exportRecords: true,
    });
    expect(permissionsForRole("hod")).toMatchObject({
      addRecords: false,
      editRecords: true,
      deleteRecords: false,
      exportRecords: true,
    });
  });

  it("authenticates all three demo roles, restores and clears sessions, and enforces page access", () => {
    expect(DEMO_ACCOUNTS.map(({ username, password }) => authenticateDemo(username, password)?.username))
      .toEqual(["supervisor", "manager", "hod"]);
    expect(authenticateDemo("supervisor", "wrong")).toBeNull();
    expect(pageAllowed("supervisor", "/production")).toBe(true);
    expect(pageAllowed("supervisor", "/reports")).toBe(false);
    expect(pageAllowed("manager", "/reports")).toBe(true);
    expect(pageAllowed("hod", "/operators")).toBe(false);
    expect(redirectTargetForSession(null, "/quality")).toBe("/login");
    expect(redirectTargetForSession(null, "/login")).toBeNull();
    expect(redirectTargetForSession({ username: "supervisor", role: "supervisor", displayName: "Shift Supervisor" }, "/quality")).toBe("/");
    expect(redirectTargetForSession({ username: "supervisor", role: "supervisor", displayName: "Shift Supervisor" }, "/operators")).toBe("/");
    expect(redirectTargetForSession({ username: "supervisor", role: "supervisor", displayName: "Shift Supervisor" }, "/reports")).toBe("/");
    expect(redirectTargetForSession({ username: "manager", role: "manager", displayName: "Production Manager" }, "/operators")).toBeNull();
    expect(redirectTargetForSession({ username: "hod", role: "hod", displayName: "Head of Department" }, "/operators")).toBe("/");
    expect(redirectTargetForSession({ username: "hod", role: "hod", displayName: "Head of Department" }, "/quality")).toBeNull();
    expect(redirectTargetForSession({ username: "supervisor", role: "supervisor", displayName: "Shift Supervisor" }, "/production")).toBeNull();

    const manager = authenticateDemo("manager", "manager");
    expect(manager).not.toBeNull();
    if (!manager) throw new Error("Manager demo account failed authentication.");
    writeDemoSession(manager);
    expect(localStorage.getItem(DEMO_SESSION_STORAGE_KEY)).not.toBeNull();
    expect(readDemoSession()).toEqual(manager);
    writeDemoSession(null);
    expect(readDemoSession()).toBeNull();
  });

  it("sums shift shortage once and keeps an estimate out of operating time", () => {
    const records: ProductionRecord[] = [
      { ...sampleRecord(), id: "h1", time: "06:00", productionShots: 100, actual: 100, machineCounterShots: 150, estimatedDowntimeMinutes: 40 },
      { ...sampleRecord(), id: "h2", time: "08:00", productionShots: 80, actual: 80, machineCounterShots: 150 },
    ];
    expect(summedShiftShortage(records)).toBe(30);
    const kpis = calculateKPIs(records, [{
      id: "dt1",
      date: "2026-11-23",
      time: "07:00",
      shift: "Shift A",
      machineId: "120t",
      machine: "120T",
      reason: "Die Setup",
      duration: 60,
      note: "Demo stoppage",
    }]);
    expect(kpis.shiftShortageExcess).toBe(30);
    expect(kpis.estimatedDowntimeMinutes).toBe(40);
    expect(kpis.operatingMinutes).toBeNull();
    expect(kpis.totalDowntimeMinutes).toBe(0);
  });
});

describe("Workbook import", () => {
  function workbookBuffer(sheets: Record<string, unknown[][]>) {
    const workbook = XLSX.utils.book_new();
    Object.entries(sheets).forEach(([name, rows]) => {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name);
    });
    const written = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer | Uint8Array;
    if (written instanceof ArrayBuffer) return written;
    const copy = new ArrayBuffer(written.byteLength);
    new Uint8Array(copy).set(written);
    return copy;
  }

  it("reads known machine sheets, skips unrelated sheets, and does not fill blank cells", async () => {
    const parsed = await parseWorkbook(workbookBuffer({
      "120T": [
        ["Plant log"],
        ["Date", "Shift", "Production Shots", "Target", "Off Shots", "Actual/OK", "Supervisor"],
        ["2026-11-23", "Shift A", "100", "120", "", "", "R. Mehta"],
        ["2026-11-23", "Shift A", "10", "10", "0", "0", ""],
      ],
      Notes: [["Hello", "this is not production"]],
      "420T-II": [
        ["Date", "Shift", "Actual", "Target", "Good shots"],
        ["2026-11-24", "Shift B", "50", "60", "48"],
      ],
    }));

    expect(parsed.skippedSheetNames).toContain("Notes");
    const sheet120 = parsed.sheets.find((sheet) => sheet.sheetName === "120T");
    const sheet420 = parsed.sheets.find((sheet) => sheet.sheetName === "420T-II");
    expect(sheet120?.recognized).toBe(true);
    expect(sheet120?.headerRowIndex).toBe(1);
    expect(sheet120?.machineName).toBe("120T");
    expect(sheet420?.recognized).toBe(true);
    expect(sheet420?.machineName).toBe("420T-II");
    if (!sheet120 || !sheet420) throw new Error("Expected machine sheets were not recognized.");

    const first = validateImportedRows(sheet120.rows, inferImportMapping(sheet120.headers), {
      defaultMachine: "120T",
      sheetName: "120T",
      headerRowNumber: 2,
      headers: sheet120.headers,
    });
    expect(first.valid).toHaveLength(2);
    expect(first.valid[0]?.machine).toBe("120T");
    expect(first.valid[0]?.actual).toBe(100);
    expect(first.valid[0]?.offShots).toBeUndefined();
    expect(first.valid[0]?.goodShots).toBeUndefined();
    expect(first.valid[0]?.operator).toBe("");
    expect(first.valid[0]?.time).toBe("");
    expect(first.valid[0]?.shiftSupervisor).toBe("R. Mehta");
    expect(first.valid[1]?.offShots).toBe(0);
    expect(first.valid[1]?.goodShots).toBe(0);

    const second = validateImportedRows(sheet420.rows, inferImportMapping(sheet420.headers), {
      defaultMachine: sheet420.machineName ?? "420T-II",
      sheetName: sheet420.sheetName,
      headers: sheet420.headers,
    });
    expect(second.valid[0]?.machine).toBe("420T-II");
    expect(second.valid[0]?.goodShots).toBe(48);
    expect(second.valid[0]?.rejectedShots).toBeUndefined();
    expect(calculatedRejectionShots(second.valid[0] ?? sampleRecord())).toBe(2);
  });

  it("keeps a typed rejection when it is not production minus actual", async () => {
    const parsed = await parseWorkbook(workbookBuffer({
      "120T": [
        ["MACHINE NAME", "DATE", "SHIFT SUPERVISIORS", "OPERATORS", "SHIFT", "ITEM CODE", "TARGET", "HOURS", "OFF SHOTS", "PROD SHOT", "OKSHOT", "REJ SHOT"],
        ["120T", "2026-10-01", "MANJU", "BABULAL", "A", "1291", "120", "08:01/09", "0", "10", "0", "0"],
      ],
    }));
    const sheet = parsed.sheets.find((item) => item.sheetName === "120T");
    if (!sheet) throw new Error("120T sheet was not recognized.");
    const result = validateImportedRows(sheet.rows, inferImportMapping(sheet.headers), {
      defaultMachine: "120T",
      sheetName: "120T",
      headerRowNumber: 1,
      headers: sheet.headers,
    });
    expect(result.issues).toEqual([]);
    expect(result.valid).toHaveLength(1);
    expect(result.valid[0]?.productionShots).toBe(10);
    expect(result.valid[0]?.goodShots).toBe(0);
    expect(result.valid[0]?.rejectedShots).toBe(0);
    expect(result.valid[0]?.hoursEntry).toBe("08:01/09");
    expect(result.valid[0]?.hours).toBe(1);
    expect(result.valid[0]?.operator).toBe("BABULAL");
    expect(result.valid[0]?.shiftSupervisor).toBe("MANJU");
    expect(result.valid[0]?.shift).toBe("Shift A");
  });

  it("imports the filled October workbook, exports the client layout, and re-imports it", async () => {
    const storageKey = "hpdc_production_records_v2";
    const storedBefore = localStorage.getItem(storageKey);
    const workbookPath = "C:/Users/shubh/Downloads/Dolphin diecast -20261204T130035Z-1-001/Dolphin diecast/MHPDC FOR OCT-2026-Filled.xlsx";
    const file = fs.readFileSync(workbookPath);
    const copy = new ArrayBuffer(file.byteLength);
    new Uint8Array(copy).set(file);
    const source = XLSX.read(copy, { type: "array", cellDates: false });
    const parsed = await parseWorkbook(copy);

    expect(parsed.skippedSheetNames).toEqual(expect.arrayContaining([
      "MASTER LIST OF DEVELOPED ITEMS",
      "ALPHA VALUES",
      "Chart2",
      "Sheet1",
      "OPERATOR PERFORMANCE",
    ]));
    expect(parsed.sheets.filter((sheet) => sheet.recognized).map((sheet) => sheet.sheetName)).toEqual([
      "120T",
      "150T",
      "180T",
      "420T-I",
      "420T-II",
      "800T",
    ]);

    const imported = parsed.sheets.filter((sheet) => sheet.recognized).flatMap((sheet) => {
      const result = validateImportedRows(sheet.rows, inferImportMapping(sheet.headers), {
        defaultMachine: sheet.machineName ?? sheet.sheetName,
        sheetName: sheet.sheetName,
        headerRowNumber: sheet.headerRowIndex + 1,
        headers: sheet.headers,
      });
      expect(result.requiredMappingMissing, sheet.sheetName).toEqual([]);
      if (sheet.sheetName === "150T") {
        expect(result.issues).toEqual([{ row: 428, errors: ["NON FILLING must be a non-negative number."] }]);
      } else {
        expect(result.issues, sheet.sheetName).toEqual([]);
      }
      const expected = sourceTotals(source.Sheets[sheet.sheetName]);
      const excluded = sheet.sheetName === "150T" ? { rows: 1, prod: 136, ok: 136, rej: 0 } : { rows: 0, prod: 0, ok: 0, rej: 0 };
      expect(result.valid).toHaveLength(expected.rows - excluded.rows);
      expect(sum(result.valid, (record) => record.productionShots ?? record.actual)).toBe(expected.prod - excluded.prod);
      expect(sum(result.valid, (record) => record.actualShots ?? record.goodShots ?? 0)).toBe(expected.ok - excluded.ok);
      expect(sum(result.valid, (record) => record.rejectedShots ?? 0)).toBe(expected.rej - excluded.rej);
      expect(sum(result.valid, (record) => record.rejectionEntries?.find((entry) => entry.reasonCode === "NON_FILLING")?.quantity ?? 0))
        .toBe(sourceReasonSum(source.Sheets[sheet.sheetName], "NON FILLING"));
      return result.valid;
    });

    const first = imported.find((record) => record.machineId === "120t");
    expect(first?.date).toBe("2026-10-01");
    expect(first?.operator).toBe("BABULAL");
    expect(first?.shiftSupervisor).toBe("MANJU");
    expect(first?.hoursEntry).toBe("08:01/09");
    expect(first?.productionShots).toBe(41);
    expect(first?.goodShots).toBe(41);
    expect(first?.rejectedShots).toBe(0);
    expect(first?.ingotAlloy).toBe("ALLOYTECH");
    expect(first?.machineCounterShots).toBeUndefined();
    expect(first?.plungerChanged).toBeUndefined();
    expect(first?.plungerOpeningBalance).toBeUndefined();
    expect(first?.historicalPlungerLife).toBe(2013);
    expect(plungerLifeByRecordId(imported).get(first?.id ?? "")).not.toBe(2013);
    expect(imported.some((record) => record.machineId === "180t" && record.date.includes("TRIAL"))).toBe(true);
    expect(imported.some((record) => record.machineId === "120t" && record.productionShots === 10 && record.goodShots === 0 && record.rejectedShots === 0)).toBe(true);
    expect(reasonCodeForSheetHeader("180t", "DRAG WELD MARK")).toBe("DRAG_WELD_MARK_PLAIN");
    expect(reasonCodeForSheetHeader("420t-ii", "DAMAGE / CRACK")).toBe("DAMAGE_CRACK");

    const exported = await buildClientWorkbook(imported);
    const rows120 = imported.filter((record) => record.machineId === "120t");
    expect(numericColumnCount(exported, "120T", "TOTAL SHOTS PRODUCED")).toBe(shiftItemTotals(rows120).length);
    expect(numericColumnSum(exported, "120T", "TOTAL SHOTS PRODUCED")).toBe(sum(rows120, (record) => record.productionShots ?? record.actual));
    expect(numericColumnSum(exported, "120T", "ACTUAL")).toBe(sum(rows120, (record) => record.actualShots ?? record.goodShots ?? 0));
    expect(numericColumnSum(exported, "120T", "TOTAL REJ")).toBe(sum(rows120, (record) => record.rejectedShots ?? 0));
    expect(numericColumnSum(exported, "120T", "TOTAL OFF SHOTS")).toBe(sum(rows120, (record) => record.offShots ?? 0));
    expect(numericColumnSum(exported, "120T", "TOTAL NO OF NC")).toBe(shiftItemTotals(rows120).reduce((total, row) => total + row.totalNC, 0));
    expect(numericColumnSum(exported, "120T", "ACTUAL+NC")).toBe(shiftItemTotals(rows120).reduce((total, row) => total + row.actualPlusNC, 0));
    const knownShortage = shiftShotBalances(rows120).filter((row) => row.shortageExcess != null);
    expect(numericColumnCount(exported, "120T", "SHORTAGE / EXCESS")).toBe(knownShortage.length);
    expect(numericColumnSum(exported, "120T", "SHORTAGE / EXCESS")).toBe(knownShortage.reduce((total, row) => total + (row.shortageExcess ?? 0), 0));
    const roundTrip = await parseWorkbook(exported);
    const returned = roundTrip.sheets.filter((sheet) => sheet.recognized).flatMap((sheet) => {
      const result = validateImportedRows(sheet.rows, inferImportMapping(sheet.headers), {
        defaultMachine: sheet.machineName ?? sheet.sheetName,
        sheetName: sheet.sheetName,
        headerRowNumber: sheet.headerRowIndex + 1,
        headers: sheet.headers,
      });
      expect(result.issues, sheet.sheetName).toEqual([]);
      return result.valid;
    });
    expect(returned).toHaveLength(imported.length);
    expect(sum(returned, (record) => record.productionShots ?? record.actual)).toBe(sum(imported, (record) => record.productionShots ?? record.actual));
    expect(sum(returned, (record) => record.actualShots ?? record.goodShots ?? 0)).toBe(sum(imported, (record) => record.actualShots ?? record.goodShots ?? 0));
    expect(sum(returned, (record) => record.rejectedShots ?? 0)).toBe(sum(imported, (record) => record.rejectedShots ?? 0));
    expect(returned.find((record) => record.machineId === "120t")?.hoursEntry).toBe("08:01/09");
    expect(returned.find((record) => record.machineId === "120t" && record.productionShots === 41 && record.hoursEntry === "08:01/09")?.historicalPlungerLife).toBe(2013);
    expect(mismatchCount(returned)).toBe(mismatchCount(imported));
    expect(mismatchCount(imported)).toBeGreaterThan(0);

    expect(localStorage.getItem(storageKey)).toBe(storedBefore);
    expect(demoProductionRecords).toHaveLength(24);
    expect(demoProductionRecords.reduce((total, record) => total + record.actual, 0)).toBe(65590);
    expect(demoProductionRecords.reduce((total, record) => total + rejectionCount(record), 0)).toBe(1817);
  }, 60000);
});

function sheetGrid(buffer: ArrayBuffer, sheetName: string): (string | number)[][] {
  const book = XLSX.read(buffer, { type: "array" });
  const sheet = book.Sheets[sheetName];
  if (!sheet) throw new Error(`${sheetName} was not exported.`);
  return XLSX.utils.sheet_to_json<(string | number)[]>(sheet, { header: 1, raw: true, defval: "" });
}

function columnIndex(headers: (string | number)[] | undefined, header: string, occurrence = 0): number {
  let seen = 0;
  for (let index = 0; index < (headers?.length ?? 0); index += 1) {
    if (headers?.[index] !== header) continue;
    if (seen === occurrence) return index;
    seen += 1;
  }
  throw new Error(`${header} occurrence ${occurrence} was not exported.`);
}

function numericColumnSum(buffer: ArrayBuffer, sheetName: string, header: string, occurrence = 0): number {
  const grid = sheetGrid(buffer, sheetName);
  const column = columnIndex(grid[2], header, occurrence);
  return grid.slice(4).reduce((total, row) => {
    const value = row?.[column];
    return total + (typeof value === "number" && Number.isFinite(value) ? value : 0);
  }, 0);
}

function numericColumnCount(buffer: ArrayBuffer, sheetName: string, header: string, occurrence = 0): number {
  const grid = sheetGrid(buffer, sheetName);
  const column = columnIndex(grid[2], header, occurrence);
  return grid.slice(4).filter((row) => typeof row?.[column] === "number").length;
}

function sum(records: ProductionRecord[], value: (record: ProductionRecord) => number): number {
  return records.reduce((total, record) => total + value(record), 0);
}

function mismatchCount(records: ProductionRecord[]): number {
  return records.filter((record) => {
    const production = record.productionShots ?? record.actual;
    const actual = record.actualShots ?? record.goodShots;
    return typeof record.rejectedShots === "number"
      && typeof actual === "number"
      && Math.abs(record.rejectedShots - (production - actual)) > 0.001;
  }).length;
}

function sourceTotals(sheet: XLSX.WorkSheet | undefined): { rows: number; prod: number; ok: number; rej: number } {
  if (!sheet?.["!ref"]) return { rows: 0, prod: 0, ok: 0, rej: 0 };
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  let rows = 0;
  let prod = 0;
  let ok = 0;
  let rej = 0;
  for (let row = 4; row <= range.e.r; row += 1) {
    const date = sheet[XLSX.utils.encode_cell({ r: row, c: 1 })];
    if (date?.v == null || date.v === "") continue;
    rows += 1;
    prod += Number(sheet[XLSX.utils.encode_cell({ r: row, c: 14 })]?.v ?? 0);
    ok += Number(sheet[XLSX.utils.encode_cell({ r: row, c: 15 })]?.v ?? 0);
    rej += Number(sheet[XLSX.utils.encode_cell({ r: row, c: 16 })]?.v ?? 0);
  }
  return { rows, prod, ok, rej };
}

function sourceReasonSum(sheet: XLSX.WorkSheet | undefined, header: string): number {
  if (!sheet?.["!ref"]) return 0;
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  let column = -1;
  for (let index = 0; index <= range.e.c; index += 1) {
    const cell = sheet[XLSX.utils.encode_cell({ r: 2, c: index })];
    if (String(cell?.v ?? "").trim() === header) {
      column = index;
      break;
    }
  }
  if (column < 0) return 0;
  let total = 0;
  for (let row = 4; row <= range.e.r; row += 1) {
    const date = sheet[XLSX.utils.encode_cell({ r: row, c: 1 })];
    if (date?.v == null || date.v === "") continue;
    const value = Number(sheet[XLSX.utils.encode_cell({ r: row, c: column })]?.v ?? 0);
    if (Number.isFinite(value)) total += value;
  }
  return total;
}

describe("Stored record compatibility", () => {
  const key = "hpdc_production_records_v2";

  afterEach(() => {
    localStorage.removeItem(key);
  });

  it("initializes saved records with one storage read and seeds defaults when storage is empty", () => {
    localStorage.setItem(key, JSON.stringify([{ ...sampleRecord(), id: "stored-one" }]));
    const readStored = vi.spyOn(Storage.prototype, "getItem");
    const loaded = productionService.initializeRecords();
    expect(readStored).toHaveBeenCalledTimes(1);
    expect(loaded.map((record) => record.id)).toEqual(["stored-one"]);

    readStored.mockClear();
    localStorage.removeItem(key);
    const seeded = productionService.initializeRecords();
    expect(readStored).toHaveBeenCalledTimes(1);
    expect(seeded).toHaveLength(demoProductionRecords.length);
    expect(JSON.parse(localStorage.getItem(key) ?? "[]")).toHaveLength(demoProductionRecords.length);
    readStored.mockRestore();
  });

  it("updates a saved manual rejection after Actual/OK shots change", async () => {
    const created = calculateProductionFigures({
      hourlyTarget: 120,
      hours: 1,
      targetOverride: 120,
      productionShots: 120,
      actualShots: 110,
      offShots: 0,
      cavity: 2,
      shotWeight: 1,
    });
    expect(created.rejectedShots).toBe(10);
    expect(created.rejectedQuantity).toBe(20);
    expect(rejectionPercent(created.rejectedShots, 120)).toBe(8.3);

    const manual: ProductionRecord = {
      ...sampleRecord(),
      id: "man-1",
      source: "manual",
      date: "2026-12-01",
      target: 120,
      actual: 120,
      productionShots: 120,
      goodShots: 110,
      actualShots: 110,
      rejectedShots: 10,
      rejectedQuantity: 20,
      cavity: 2,
      operatorRejections: 0,
      qaRejections: 0,
      rejectionEntries: [{ reasonCode: "CRACK", quantity: 3 }],
      reasonRejectionTotal: 3,
      startupOnShot: 1,
      reworkQuantity: 2,
      ncQuantity: 4,
    };
    const edited = calculateProductionFigures({
      hourlyTarget: 120,
      hours: 1,
      targetOverride: 120,
      productionShots: 120,
      actualShots: 115,
      offShots: 0,
      cavity: 2,
      shotWeight: 1,
    });
    expect(edited.rejectedShots).toBe(5);
    expect(edited.rejectedQuantity).toBe(10);
    expect(rejectionFieldsForSave(manual, edited.rejectedShots)).toEqual({ rejectedShots: 5 });
    expect(rejectionPercent(edited.rejectedShots, 120)).toBe(4.2);

    const importedPositive: ProductionRecord = {
      ...manual,
      id: "imp-pos",
      source: "imported",
      time: "08:00",
      rejectedShots: 7,
      rejectedQuantity: 14,
    };
    const importedZero: ProductionRecord = {
      ...importedPositive,
      id: "imp-zero",
      time: "10:00",
      rejectedShots: 0,
      rejectedQuantity: 0,
    };
    const importedBlank: ProductionRecord = {
      ...manual,
      id: "imp-blank",
      source: "imported",
      time: "12:00",
    };
    delete (importedBlank as { rejectedShots?: number }).rejectedShots;
    delete (importedBlank as { rejectedQuantity?: number }).rejectedQuantity;
    delete (importedBlank as { operatorRejections?: number }).operatorRejections;
    delete (importedBlank as { qaRejections?: number }).qaRejections;
    const demo = demoProductionRecords[0];
    if (!demo) throw new Error("Demo records are missing.");
    expect(rejectionFieldsForSave(importedPositive, edited.rejectedShots)).toEqual({});
    expect(rejectionFieldsForSave(importedZero, edited.rejectedShots)).toEqual({});
    expect(rejectionFieldsForSave(importedBlank, edited.rejectedShots)).toEqual({});
    expect(hasStoredRejection(importedBlank)).toBe(false);
    expect(rejectionFieldsForSave(demo, edited.rejectedShots)).toEqual({});

    localStorage.setItem(key, JSON.stringify([manual, importedPositive, importedZero, importedBlank, demo]));
    const savedManual = await productionService.updateRecord(manual.id, {
      actual: 120,
      productionShots: 120,
      goodShots: 115,
      actualShots: 115,
      rejectedShots: edited.rejectedShots,
      rejectedQuantity: edited.rejectedQuantity,
      rejectionEntries: [{ reasonCode: "CRACK", quantity: 3 }],
      reasonRejectionTotal: 3,
      startupOnShot: 1,
      reworkQuantity: 2,
      ncQuantity: 4,
    });
    expect(savedManual.source).toBe("manual");
    expect(savedManual.rejectedShots).toBe(5);
    expect(savedManual.rejectedQuantity).toBe(10);
    expect(savedManual.rejectionEntries).toEqual([{ reasonCode: "CRACK", quantity: 3 }]);
    expect(savedManual.startupOnShot).toBe(1);
    expect(savedManual.reworkQuantity).toBe(2);
    expect(savedManual.ncQuantity).toBe(4);
    const manualKpis = calculateKPIs([savedManual], []);
    expect(manualKpis.totalRejections).toBe(5);
    expect(manualKpis.rejectionRate).toBe(4.2);
    const manualGroup = shiftItemTotals([savedManual])[0];
    expect(manualGroup?.totalRejections).toBe(5);
    expect(manualGroup?.rejectionPct).toBe(4.2);

    const savedPositive = await productionService.updateRecord(importedPositive.id, { goodShots: 115, actualShots: 115 });
    const savedZero = await productionService.updateRecord(importedZero.id, { goodShots: 115, actualShots: 115 });
    const savedBlank = await productionService.updateRecord(importedBlank.id, { goodShots: 115, actualShots: 115 });
    const savedDemo = await productionService.updateRecord(demo.id, { goodShots: 115, actualShots: 115 });
    expect(savedPositive.source).toBe("imported");
    expect(savedPositive.rejectedShots).toBe(7);
    expect(savedPositive.rejectedQuantity).toBe(14);
    expect(savedZero.rejectedShots).toBe(0);
    expect(savedZero.rejectedQuantity).toBe(0);
    expect(savedBlank.rejectedShots).toBeUndefined();
    expect(savedBlank.rejectedQuantity).toBeUndefined();
    expect(savedBlank.rejectionEntries).toEqual([{ reasonCode: "CRACK", quantity: 3 }]);
    expect(savedDemo.source).toBe("demo");
    expect(savedDemo.rejectedShots).toBeUndefined();
    expect(rejectionCount(savedDemo)).toBe(rejectionCount(demo));

    const stored = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    const exported = await buildClientWorkbook(stored);
    const grid = sheetGrid(exported, "120T");
    const headers = grid[2] ?? [];
    const productionColumn = columnIndex(headers, "PROD SHOT");
    const rejectionColumn = columnIndex(headers, "REJ SHOT");
    const quantityColumn = columnIndex(headers, "NO OF REJ");
    const data = grid.slice(4);
    expect(data.some((line) => line[productionColumn] === 120 && line[rejectionColumn] === 5 && line[quantityColumn] === 10)).toBe(true);
    expect(data.some((line) => line[productionColumn] === 120 && line[rejectionColumn] === 7 && line[quantityColumn] === 14)).toBe(true);
    expect(data.some((line) => line[productionColumn] === 120 && line[rejectionColumn] === 0 && line[quantityColumn] === 0)).toBe(true);
    expect(data.some((line) => line[productionColumn] === 120 && line[columnIndex(headers, "OKSHOT")] === 115 && line[rejectionColumn] === "")).toBe(true);
    const manualGrid = sheetGrid(await buildClientWorkbook([savedManual]), "120T");
    const manualHeaders = manualGrid[2] ?? [];
    const manualRow = manualGrid[4] ?? [];
    expect(manualRow[columnIndex(manualHeaders, "REJ SHOT")]).toBe(5);
    expect(manualRow[columnIndex(manualHeaders, "NO OF REJ")]).toBe(10);
    expect(manualRow[columnIndex(manualHeaders, "TOTAL REJ")]).toBe(5);
    expect(manualRow[columnIndex(manualHeaders, "REJ  %")]).toBe(4.2);

    const parsed = await parseWorkbook(exported);
    const sheet = parsed.sheets.find((item) => item.sheetName === "120T");
    if (!sheet) throw new Error("120T export was not recognized.");
    const mapping = inferImportMapping(sheet.headers);
    const result = validateImportedRows(sheet.rows, mapping, {
      defaultMachine: "120T",
      sheetName: "120T",
      headerRowNumber: sheet.headerRowIndex + 1,
      headers: sheet.headers,
    });
    expect(result.issues).toEqual([]);
    const returnedManual = result.valid.find((record) => record.productionShots === 120 && record.goodShots === 115);
    const returnedPositive = result.valid.find((record) => record.rejectedShots === 7);
    const returnedZero = result.valid.find((record) => record.rejectedShots === 0);
    const returnedBlank = result.valid.find((record) => record.time === "12:00");
    expect(returnedManual?.rejectedShots).toBe(5);
    expect(returnedManual?.rejectedQuantity).toBe(10);
    expect(returnedPositive?.rejectedQuantity).toBe(14);
    expect(returnedZero?.rejectedShots).toBe(0);
    expect(returnedBlank?.rejectedShots).toBeUndefined();
    expect(demoProductionRecords).toHaveLength(24);
    expect(demoProductionRecords.reduce((total, record) => total + record.actual, 0)).toBe(65590);
    expect(demoProductionRecords.reduce((total, record) => total + rejectionCount(record), 0)).toBe(1817);
  });

  it("keeps zero production and a target override in separate units", () => {
    const figures = calculateProductionFigures({
      hourlyTarget: 250,
      hours: 0,
      targetOverride: null,
      productionShots: 0,
      actualShots: 0,
      offShots: 0,
      cavity: 2,
      shotWeight: 480,
    });
    expect(figures.target).toBe(250);
    expect(figures.rejectedShots).toBe(0);
    expect(figures.quantity).toBe(0);
    expect(figures.totalShotWeight).toBe(0);
    expect(estimateDowntimeMinutes({ hours: 0, target: 0, productionShots: 0, offShots: 0 })).toBeNull();
  });

  it("counts missing rejections as zero and keeps their production in the rate", () => {
    const rated = sampleRecord();
    const unrated = {
      ...sampleRecord(),
      id: "plain",
      actual: 500,
      productionShots: 500,
      goodShots: undefined as unknown as number,
      operatorRejections: undefined as unknown as number,
      qaRejections: undefined as unknown as number,
    };
    delete (unrated as { rejectedShots?: number }).rejectedShots;
    expect(hasStoredRejection(unrated)).toBe(false);
    const kpis = calculateKPIs([rated, unrated], []);
    expect(kpis.totalProduction).toBe(rated.actual + 500);
    expect(kpis.totalRejections).toBe(rated.operatorRejections + rated.qaRejections);
    expect(kpis.rejectionRate).toBe(6.7);
  });

  it("does not write display-only item master fields when a partial edit is saved", async () => {
    const legacy: ProductionRecord = {
      id: "old-1",
      date: "2026-01-01",
      time: "00:00",
      machineId: "120t",
      machine: "120T",
      operator: "A",
      part: "HPDC-PH-101 (Pump Housing)",
      shift: "Shift B",
      target: 10,
      actual: 8,
      goodShots: 7,
      offShots: 1,
      operatorRejections: 1,
      qaRejections: 0,
      source: "demo",
    };
    localStorage.setItem(key, JSON.stringify([legacy]));
    const updated = await productionService.updateRecord("old-1", { dieCoatLitres: 2, heatNumber: "H1" });
    expect(updated.dieCoatLitres).toBe(2);
    expect(updated.shotWeight).toBeTypeOf("number");
    const stored = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    expect(stored[0]?.dieCoatLitres).toBe(2);
    expect(stored[0]?.heatNumber).toBe("H1");
    expect(stored[0]?.shotWeight).toBeUndefined();
    expect(stored[0]?.actual).toBe(8);
    expect(stored[0]?.time).toBe("00:00");
  });

  it("keeps only the selected sacrifice types when the total is saved", async () => {
    const legacy: ProductionRecord = {
      ...sampleRecord(),
      id: "sac-1",
      startupOnShot: 2,
      blowHoleCheck: 1,
      proofMachining: 4,
      totalSacrifice: 7,
    };
    localStorage.setItem(key, JSON.stringify([legacy]));
    const kept = await productionService.updateRecord("sac-1", { dieCoatLitres: 1 });
    expect(kept.startupOnShot).toBe(2);
    expect(kept.blowHoleCheck).toBe(1);
    const updated = await productionService.updateRecord("sac-1", { startupOnShot: 3, totalSacrifice: 3 });
    expect(updated.startupOnShot).toBe(3);
    expect(updated.blowHoleCheck).toBeUndefined();
    expect(updated.proofMachining).toBeUndefined();
    expect(updated.totalSacrifice).toBe(3);
  });

  it("saves a negative estimated downtime and keeps it in exports", async () => {
    const seed: ProductionRecord = {
      ...sampleRecord(),
      id: "seed-downtime",
      date: "2026-12-08",
      time: "09:00",
      estimatedDowntimeMinutes: 0,
    };
    localStorage.setItem(key, JSON.stringify([seed]));
    const minutes = estimateDowntimeMinutes({
      hours: 1,
      target: 100,
      productionShots: 120,
      offShots: 5,
    });
    expect(minutes).toBe(-15);
    const saved = await productionService.addRecord({
      date: "2026-12-08",
      time: "08:00",
      machineId: "120t",
      machine: "120T",
      operator: "E2E Tester",
      part: "Cover D01 L-Gr DA M120 50094182",
      shift: "Shift A",
      target: 100,
      actual: 120,
      productionShots: 120,
      goodShots: 110,
      actualShots: 110,
      offShots: 5,
      operatorRejections: 0,
      qaRejections: 0,
      estimatedDowntimeMinutes: minutes ?? 0,
    });
    expect(saved.estimatedDowntimeMinutes).toBe(-15);
    const stored = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    const row = stored.find((record) => record.id === saved.id);
    expect(row?.estimatedDowntimeMinutes).toBe(-15);
    expect(calculateKPIs(stored, []).estimatedDowntimeMinutes).toBe(-15);
    expect(productionRecordExportRows(stored).find((record) => record["Operator"] === "E2E Tester")?.["Estimated downtime (min)"]).toBe(-15);
    const grid = sheetGrid(await buildClientWorkbook(stored), "120T");
    const headers = grid[2] ?? [];
    const data = grid.slice(4).find((line) => line[columnIndex(headers, "PROD SHOT")] === 120);
    expect(data?.[columnIndex(headers, "IDEL HRS")]).toBe(-15);

    const imported = await productionService.importRecords([{
      date: "2026-12-08",
      time: "10:00",
      machineId: "150t",
      machine: "150T",
      operator: "E2E Import",
      part: "Import downtime",
      shift: "Shift A",
      target: 100,
      actual: 120,
      productionShots: 120,
      goodShots: 110,
      actualShots: 110,
      offShots: 5,
      operatorRejections: 0,
      qaRejections: 0,
      estimatedDowntimeMinutes: -15,
    }]);
    expect(imported.addedCount).toBe(1);
    expect(imported.invalidCount).toBe(0);
    const afterImport = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    expect(afterImport.find((record) => record.operator === "E2E Import")?.estimatedDowntimeMinutes).toBe(-15);
  });

  it("saves an optional rejection comment, keeps it after reload, and exports it only in CSV", async () => {
    localStorage.setItem(key, JSON.stringify([]));
    const saved = await productionService.addRecord({
      date: "2026-12-08",
      time: "11:00",
      machineId: "120t",
      machine: "120T",
      operator: "Comment Tester",
      part: "HPDC-PH-101 (Pump Housing)",
      shift: "Shift A",
      target: 100,
      actual: 40,
      productionShots: 40,
      goodShots: 38,
      actualShots: 38,
      offShots: 0,
      operatorRejections: 1,
      qaRejections: 1,
      rejectionComment: "Gate porosity",
    });
    expect(saved.rejectionComment).toBe("Gate porosity");
    expect(saved.actual).toBe(40);

    const reloaded = await productionService.getRecords();
    const storedRow = reloaded.find((record) => record.id === saved.id);
    expect(storedRow?.rejectionComment).toBe("Gate porosity");
    expect(storedRow?.operatorRejections).toBe(1);

    const edited = await productionService.updateRecord(saved.id, { rejectionComment: "Updated after reload" });
    expect(edited.rejectionComment).toBe("Updated after reload");
    expect(edited.actual).toBe(40);
    expect(edited.goodShots).toBe(38);
    const persisted = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    expect(persisted.find((record) => record.id === saved.id)?.rejectionComment).toBe("Updated after reload");

    const cleared = await productionService.updateRecord(saved.id, { rejectionComment: "" });
    expect(cleared.rejectionComment).toBe("");
    expect((JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[])
      .find((record) => record.id === saved.id)?.rejectionComment).toBe("");

    const withComment = { ...cleared, rejectionComment: "Gate porosity" };
    const withoutComment = { ...cleared };
    delete withoutComment.rejectionComment;
    const csv = productionRecordExportRows([withComment, withoutComment]);
    expect(csv[0]?.["Rejection comment"]).toBe("Gate porosity");
    expect(csv[1]?.["Rejection comment"]).toBe("");

    const excelWithComment = sheetGrid(await buildClientWorkbook([withComment]), "120T");
    const excelWithoutComment = sheetGrid(await buildClientWorkbook([withoutComment]), "120T");
    expect(excelWithComment[2]).toEqual(excelWithoutComment[2]);
    expect(JSON.stringify(excelWithComment)).not.toContain("Gate porosity");
    expect((excelWithComment[2] ?? []).join("|")).not.toMatch(/comment/i);
  });

  it("rejects non-finite imported values without changing stored production data", async () => {
    const before = await productionService.getRecords();
    const result = await productionService.importRecords([{
      ...sampleRecord(),
      date: "2026-11-24",
      time: "06:00",
      operatorRejections: Number.NaN,
    }]);
    expect(result.invalidCount).toBe(1);
    expect(result.addedCount).toBe(0);
    expect(await productionService.getRecords()).toHaveLength(before.length);
  });

  it("keeps hourly workbook rows distinct and still rejects a repeated manual time slot", async () => {
    localStorage.setItem(key, JSON.stringify(demoProductionRecords));
    expect(getRecordIdentity(demoProductionRecords[0]!)).toBe("2026-11-23|shift a|120t|06:00|hpdc-ph-101 (pump housing)");
    const manual = {
      date: "2026-12-08",
      time: "08:00",
      machineId: "120t",
      machine: "120T",
      operator: "E2E Tester",
      part: "HPDC-PH-101 (Pump Housing)",
      shift: "Shift A",
      target: 100,
      actual: 40,
      productionShots: 40,
      goodShots: 40,
      actualShots: 40,
      offShots: 0,
      operatorRejections: 0,
      qaRejections: 0,
      hours: 1,
      hoursEntry: "08:01/09",
    };
    const saved = await productionService.addRecord(manual);
    expect(saved.time).toBe("08:00");
    expect(saved.hoursEntry).toBe("08:01/09");
    await expect(productionService.addRecord({
      ...manual,
      hoursEntry: "09:01/10",
      actual: 41,
      productionShots: 41,
      goodShots: 41,
      actualShots: 41,
    })).rejects.toThrow(/already exists/);

    const imported = await productionService.importRecords([
      { ...manual, time: "", hoursEntry: "08;01/09", actual: 10, productionShots: 10, goodShots: 10, actualShots: 10 },
      { ...manual, time: "", hoursEntry: "09:01/10", actual: 11, productionShots: 11, goodShots: 11, actualShots: 11 },
      { ...manual, time: "", hoursEntry: "08:01/09", actual: 99, productionShots: 99, goodShots: 99, actualShots: 99 },
      { ...manual, time: "", hoursEntry: "08:01/09", part: "HPDC-VB-204 (Valve Body)", actual: 4, productionShots: 4, goodShots: 4, actualShots: 4 },
      { ...manual, time: "", hoursEntry: "08:01/09", machineId: "150t", machine: "150T", actual: 5, productionShots: 5, goodShots: 5, actualShots: 5 },
    ]);
    expect(imported).toMatchObject({ addedCount: 4, duplicateCount: 1, invalidCount: 0 });

    const stored = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    const originalHour = stored.find((record) => record.hoursEntry === "08;01/09" && record.part === manual.part && record.machineId === "120t");
    expect(originalHour?.actual).toBe(10);
    expect(originalHour?.time).toBe("");
    expect(stored.find((record) => record.hoursEntry === "09:01/10")?.actual).toBe(11);
    expect(stored.filter((record) => record.part === "HPDC-VB-204 (Valve Body)" && record.hoursEntry === "08:01/09")).toHaveLength(1);
    expect(stored.filter((record) => record.machineId === "150t" && record.hoursEntry === "08:01/09")).toHaveLength(1);
    expect(stored.find((record) => record.id === saved.id)?.actual).toBe(40);
    expect(stored.filter((record) => record.id.startsWith("d-"))).toHaveLength(24);

    const replay = await productionService.importRecords([
      { ...manual, time: "", hoursEntry: "08:01/09", actual: 77, productionShots: 77, goodShots: 77, actualShots: 77 },
    ]);
    expect(replay).toMatchObject({ addedCount: 0, duplicateCount: 1, invalidCount: 0 });
    const afterReplay = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    expect(afterReplay).toHaveLength(stored.length);
    expect(afterReplay.find((record) => record.id === originalHour?.id)?.actual).toBe(10);
    expect(afterReplay.find((record) => record.id === originalHour?.id)?.hoursEntry).toBe("08;01/09");
  });

  it("persists every valid October hour and does not insert the workbook again", async () => {
    localStorage.setItem(key, JSON.stringify(demoProductionRecords));
    const valid = await octoberValidRecords();
    expect(valid).toHaveLength(3143);
    expect(new Set(valid.map((record) => getRecordIdentity(record))).size).toBe(3143);
    expect(valid.every((record) => record.time === "" && Boolean(record.hoursEntry))).toBe(true);
    expect(valid.filter((record) => record.machineId === "150t")).toHaveLength(575);

    const first = await productionService.importRecords(valid.map(importPayload));
    expect(first).toMatchObject({ addedCount: 3143, duplicateCount: 0, invalidCount: 0 });

    const stored = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    const imported = stored.filter((record) => record.source === "imported");
    expect(imported).toHaveLength(3143);
    expect(stored.filter((record) => record.id.startsWith("d-"))).toHaveLength(24);
    expect(stored.filter((record) => record.id.startsWith("d-")).reduce((total, record) => total + record.actual, 0)).toBe(65590);

    const firstHour = imported.find((record) => (
      record.machineId === "120t"
      && record.date === "2026-10-01"
      && record.hoursEntry === "08:01/09"
      && record.operator === "BABULAL"
    ));
    expect(firstHour).toMatchObject({
      productionShots: 41,
      goodShots: 41,
      rejectedShots: 0,
      historicalPlungerLife: 2013,
      time: "",
    });

    const day = imported.filter((record) => record.machineId === "120t" && record.date === "2026-10-01");
    const buckets = groupRecordsByChartHour(day);
    expect(buckets.map((bucket) => bucket.time)).toEqual([
      ...Array.from({ length: 16 }, (_, index) => {
        const hour = index + 8;
        return `${String(hour).padStart(2, "0")}:01/${String(hour + 1).padStart(2, "0")}`;
      }),
      ...Array.from({ length: 8 }, (_, index) => `${String(index).padStart(2, "0")}:01/${String(index + 1).padStart(2, "0")}`),
    ]);
    expect(buckets.reduce((count, bucket) => count + bucket.records.length, 0)).toBe(day.length);

    const second = await productionService.importRecords(valid.map(importPayload));
    expect(second).toMatchObject({ addedCount: 0, duplicateCount: 3143, invalidCount: 0 });
    const persisted = JSON.parse(localStorage.getItem(key) ?? "[]") as ProductionRecord[];
    expect(persisted).toHaveLength(24 + 3143);
    const replay = await productionService.importRecords(
      persisted.filter((record) => record.source === "imported").map(importPayload),
    );
    expect(replay).toMatchObject({ addedCount: 0, duplicateCount: 3143, invalidCount: 0 });
    expect(JSON.parse(localStorage.getItem(key) ?? "[]")).toHaveLength(24 + 3143);

    const csv = productionRecordExportRows(persisted);
    expect(csv.filter((row) => row["Source"] === "imported")).toHaveLength(3143);
    const storedProduction = persisted.reduce((total, record) => total + (record.productionShots ?? record.actual), 0);
    expect(csv.reduce((total, row) => total + Number(row["Production shots"] || 0), 0)).toBe(storedProduction);
    const workbook = await buildClientWorkbook(persisted);
    const productionHeaders: Record<string, string> = {
      "120T": "PROD SHOT",
      "150T": "ON OK SHOTS",
      "180T": "ON OK SHOTS",
      "420T-I": "ON OK SHOTS",
      "420T-II": "PRODUCTION SHOT",
      "800T": "ON OK SHOTS",
    };
    let excelRows = 0;
    let excelProduction = 0;
    for (const [sheetName, header] of Object.entries(productionHeaders)) {
      const grid = sheetGrid(workbook, sheetName);
      const data = grid.slice(4).filter((row) => String(row?.[1] ?? "").trim() !== "");
      excelRows += data.length;
      excelProduction += numericColumnSum(workbook, sheetName, header);
      expect(data.length).toBe(persisted.filter((record) => record.machineId === sheetName.toLowerCase()).length);
    }
    expect(excelRows).toBe(persisted.length);
    expect(excelProduction).toBe(storedProduction);
    const grid120 = sheetGrid(workbook, "120T");
    const headers = grid120[2] ?? [];
    const babulal = grid120.slice(4).find((row) => (
      row?.[columnIndex(headers, "OPERATORS")] === "BABULAL"
      && row?.[columnIndex(headers, "HOURS")] === "08:01/09"
    ));
    expect(babulal?.[columnIndex(headers, "PROD SHOT")]).toBe(41);
    expect(babulal?.[columnIndex(headers, "OKSHOT")]).toBe(41);
  }, 90000);
});

async function octoberValidRecords(): Promise<ProductionRecord[]> {
  const file = fs.readFileSync("C:/Users/shubh/Downloads/Dolphin diecast -20261204T130035Z-1-001/Dolphin diecast/MHPDC FOR OCT-2026-Filled.xlsx");
  const copy = new ArrayBuffer(file.byteLength);
  new Uint8Array(copy).set(file);
  const parsed = await parseWorkbook(copy);
  return parsed.sheets.filter((sheet) => sheet.recognized).flatMap((sheet) => {
    const result = validateImportedRows(sheet.rows, inferImportMapping(sheet.headers), {
      defaultMachine: sheet.machineName ?? sheet.sheetName,
      sheetName: sheet.sheetName,
      headerRowNumber: sheet.headerRowIndex + 1,
      headers: sheet.headers,
    });
    if (sheet.sheetName === "150T") {
      expect(result.issues).toEqual([{ row: 428, errors: ["NON FILLING must be a non-negative number."] }]);
    } else {
      expect(result.issues, sheet.sheetName).toEqual([]);
    }
    return result.valid;
  });
}

function importPayload(record: ProductionRecord): Omit<ProductionRecord, "id" | "source"> {
  const { id: _id, source: _source, ...rest } = record;
  return rest;
}
