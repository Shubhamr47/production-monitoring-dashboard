import { describe, expect, it } from "vitest";

import { OCTOBER_OPERATOR_PLAN } from "@/lib/october-operator-plan";
import { itemMasterExtra } from "@/lib/item-master-extras";
import {
  calculateWorkbookOee,
  EMPTY_OEE_INPUTS,
  monthlyOeeApplies,
  OCTOBER_120T_OEE_TOTALS,
} from "@/lib/oee";
import { changeoverItemName, DIE_CHANGEOVER_120T, isChangeoverEntry } from "@/lib/october-changeover";
import { operatorPlanTotals, totalActualOverTotalPlan } from "@/lib/operator-performance";
import {
  calculateMachineMetrics,
  demoMachines,
  plungerLifeByRecordId,
  type ProductionRecord,
} from "@/lib/production-data";
import { oeeInputsWithMeasuredIdle, type DieIdleEntry } from "@/lib/workbook-entry-store";

const shotRecord: ProductionRecord = {
  id: "yield-1",
  date: "2026-10-01",
  time: "06:00",
  machineId: "120t",
  machine: "120T",
  operator: "A",
  part: "Part",
  shift: "Shift A",
  target: 100,
  actual: 80,
  goodShots: 40,
  offShots: 0,
  operatorRejections: 0,
  qaRejections: 0,
  source: "manual",
  productionShots: 80,
  actualShots: 40,
  estimatedDowntimeMinutes: 500,
};

describe("October 120T OEE", () => {
  it("matches workbook column C121", () => {
    const result = calculateWorkbookOee(OCTOBER_120T_OEE_TOTALS);

    expect(result.utilisation).toBeCloseTo(40715 / 44520, 12);
    expect(result.performance).toBeCloseTo(39351 / 42086.16666666667, 12);
    expect(result.overallRejections).toBeCloseTo(3044.32, 8);
    expect(result.quality).toBeCloseTo(36306.68 / 39351, 12);
    expect(result.oee).toBeCloseTo(0.7889444950715975, 12);
  });

  it("leaves OEE blank when measured idle is missing", () => {
    const result = calculateWorkbookOee({ ...OCTOBER_120T_OEE_TOTALS, idleMinutes: null });

    expect(result.oee).toBeNull();
    expect(result.missing).toContain("measured idle minutes");
  });

  it("does not treat a blank rejection block as zero rejections", () => {
    const result = calculateWorkbookOee({
      ...OCTOBER_120T_OEE_TOTALS,
      pdcRejections: null,
      fiRejections: null,
      reworkNc: null,
      qcRejections: null,
      mcRejections: null,
      shortage: null,
    });

    expect(result.quality).toBeNull();
    expect(result.oee).toBeNull();
  });

  it("calculates standard shots from an hourly target", () => {
    const result = calculateWorkbookOee({
      ...EMPTY_OEE_INPUTS,
      availableMinutes: 60,
      idleMinutes: 0,
      hourlyTarget: 120,
      actualShots: 100,
      pdcRejections: 0,
    });

    expect(result.standardShots).toBe(120);
    expect(result.oee).toBeCloseTo(100 / 120, 12);
  });

  it("keeps OEE unavailable for the other machines and separates shot yield", () => {
    const machine120 = demoMachines.find((machine) => machine.id === "120t");
    const machine150 = demoMachines.find((machine) => machine.id === "150t");
    expect(machine120).toBeDefined();
    expect(machine150).toBeDefined();

    const withInputs = calculateMachineMetrics(machine120!, [shotRecord], [], OCTOBER_120T_OEE_TOTALS);
    expect(withInputs.hasData).toBe(true);
    expect(withInputs.oeePct).toBe(78.89);
    expect(withInputs.oeeQualityPct).toBe(92.26);
    expect(withInputs.qualityPct).toBe(50);
    expect(withInputs.estimatedDowntimeMinutes).toBe(500);

    const other = calculateMachineMetrics(machine150!, [shotRecord], [], OCTOBER_120T_OEE_TOTALS);
    expect(other.hasData).toBe(false);
    expect(other.oeePct).toBe(0);
    expect(other.oeeQualityPct).toBeNull();

    const withoutInputs = calculateMachineMetrics(machine120!, [{ ...shotRecord, estimatedDowntimeMinutes: 900 }], [], null);
    expect(withoutInputs.hasData).toBe(false);
    expect(withoutInputs.oeePct).toBe(0);
  });

  it("hides the October monthly total when a date, shift, or part filter is active", () => {
    expect(monthlyOeeApplies({ date: "all", shift: "all", machine: "all", part: "all" })).toBe(true);
    expect(monthlyOeeApplies({ date: "all", shift: "all", machine: "120t", part: "all" })).toBe(true);
    expect(monthlyOeeApplies({ date: "2026-11-21", shift: "all", machine: "all", part: "all" })).toBe(false);
    expect(monthlyOeeApplies({ date: "all", shift: "Shift A", machine: "120t", part: "all" })).toBe(false);
    expect(monthlyOeeApplies({ date: "all", shift: "all", machine: "150t", part: "all" })).toBe(false);
  });

  it("uses die-wise minutes only while the idle field is blank", () => {
    const entry: DieIdleEntry = { id: "d1", date: "2026-10-01", machineId: "120t", shift: "Shift A", itemCode: "1291", idleCode: "1", minutes: 12 };
    expect(oeeInputsWithMeasuredIdle({ ...OCTOBER_120T_OEE_TOTALS, idleMinutes: null }, [entry]).idleMinutes).toBe(12);
    expect(oeeInputsWithMeasuredIdle(OCTOBER_120T_OEE_TOTALS, [entry]).idleMinutes).toBe(3805);
    expect(oeeInputsWithMeasuredIdle({ ...EMPTY_OEE_INPUTS }, []).idleMinutes).toBeNull();
  });
});

describe("October operator plan, changeover, item extras, and plunger history", () => {
  it("uses total actual divided by total plan", () => {
    const babulal = OCTOBER_OPERATOR_PLAN.find((row) => row.name === "BABULAL");
    expect(babulal).toBeDefined();
    const totals = operatorPlanTotals(babulal!);
    expect(totals.totalPlan).toBe(2916);
    expect(totals.totalActual).toBe(2419);
    expect(totals.performance).toBeCloseTo(2419 / 2916, 12);
    expect(totalActualOverTotalPlan(0, 10)).toBeNull();
    expect(totalActualOverTotalPlan(null, 10)).toBeNull();
  });

  it("keeps the 120T changeover text that the workbook wrote", () => {
    expect(DIE_CHANGEOVER_120T[0]).toMatchObject({
      date: "01-10-20206",
      supervisor: "MANJU",
      shift: "A",
      itemCode: "1291",
      itemName: "#REF!",
      dieLoadingMinutes: 25,
      preheatingMinutes: 0,
      startupMinutes: 15,
      timeTakenMinutes: 40,
    });
    expect(DIE_CHANGEOVER_120T.some((row) => row.itemName === "JIONT MAKITHA")).toBe(true);
    expect(changeoverItemName("#REF!")).toBe("");
    expect(changeoverItemName("JIONT MAKITHA")).toBe("JIONT MAKITHA");
    expect(DIE_CHANGEOVER_120T.filter(isChangeoverEntry).some((row) => String(row.serial).includes("PREPARED BY"))).toBe(false);
  });

  it("includes only item fields that the master workbook filled in", () => {
    expect(itemMasterExtra("1291")).toMatchObject({
      customerName: "Endress + Hauser Flowtec (India) Pvt Ltd",
      materialNo: "71307405",
      productManager: "Mr.ASHOKKUMAR",
    });
    expect(itemMasterExtra("1291")?.machineName).toBeUndefined();
    expect(itemMasterExtra("")).toBeUndefined();
  });

  it("keeps imported plunger history out of calculated life", () => {
    const records: ProductionRecord[] = [{
      ...shotRecord,
      id: "plunger-1",
      historicalPlungerLife: 2013,
      productionShots: 10,
      actual: 10,
      offShots: 2,
    }];

    expect(plungerLifeByRecordId(records).get("plunger-1")).toBe(12);
  });
});
