import { DIE_CHANGEOVER_120T } from "@/lib/october-changeover";
import { idleReasonForCode } from "@/lib/idle-codes";
import { ITEM_MASTER, matchItem, partLabel } from "@/lib/item-master";
import { calculateWorkbookOee, OEE_MACHINE_ID, type OeeInputFields } from "@/lib/oee";
import { rejectionReasonLabel, rejectionReasonsForMachine } from "@/lib/rejection-reasons";
import { matchesDateFilter } from "@/lib/date-filters";

export type ProductionRecord = {
  id: string;
  date: string;
  time: string;
  machineId: string;
  machine: string;
  operator: string;
  part: string;
  shift: string;
  target: number;
  /** Production shots. Kept in sync with `productionShots` for existing dashboards. */
  actual: number;
  /** Actual/OK shots. Kept in sync with `actualShots` for existing dashboards. */
  goodShots: number;
  offShots: number;
  operatorRejections: number;
  qaRejections: number;
  source: "demo" | "imported" | "manual";
  shiftSupervisor?: string;
  /** Excel row of the selected item when the code appears more than once. */
  itemSourceRow?: number;
  /** Planned hours. The stored target is the item-code lookup unless it was overridden. */
  hours?: number;
  /** Excel clock range typed for hours, such as 08:01/09. The numeric `hours` value is what calculations use. */
  hoursEntry?: string;
  productionShots?: number;
  actualShots?: number;
  machineCounterShots?: number;
  itemCode?: string;
  partName?: string;
  shotWeight?: number;
  castingWeight?: number;
  cavity?: number;
  hourlyTarget?: number;
  targetOverridden?: boolean;
  rejectedShots?: number;
  quantity?: number;
  rejectedQuantity?: number;
  totalShotsAsPerDie?: number;
  totalShotWeight?: number;
  /** Reason rows are shots. They are not subtracted from rejected shots. */
  rejectionEntries?: RejectionEntry[];
  /** Optional note for the rejection-reason section. Blank when the operator leaves it empty. */
  rejectionComment?: string;
  reasonRejectionTotal?: number;
  startupOnShot?: number;
  blowHoleCheck?: number;
  proofMachining?: number;
  concentricityCheck?: number;
  totalSacrifice?: number;
  reworkQuantity?: number;
  reworkReason?: string;
  ncQuantity?: number;
  totalNC?: number;
  actualPlusNC?: number;
  /** Idle classification. The reason is filled from the local idle-code list. */
  idleCode?: string;
  idleReason?: string;
  /** Estimated minutes. Never negative. Absent when hours or target cannot support the estimate. */
  estimatedDowntimeMinutes?: number;
  ingotAlloy?: string;
  heatNumber?: string;
  dieCoatLitres?: number;
  shotBeadsKg?: number;
  plungerSize?: string;
  /** True only when this record logs a plunger replacement. Replacement does not reset life. */
  plungerChanged?: boolean;
  /** Manual opening balance for this machine. The latest saved value is the correction. */
  plungerOpeningBalance?: number;
  /** Workbook plunger-life number. Kept separate and ignored by the calculated life. */
  historicalPlungerLife?: number;
};

export type RejectionEntry = {
  reasonCode: string;
  quantity: number;
};

export type MachineSummary = {
  id: string;
  name: string;
  tonnage: number;
  status: "Running" | "Idle" | "Maintenance";
  oee: number;
  clampingForce: string;
  platenSize: string;
  cycleTime: number;
  furnaceTemp: number;
  oilTemp: number;
  dieCode: string;
};

export type DowntimeEvent = {
  id: string;
  date: string;
  time: string;
  shift: string;
  machineId: string;
  machine: string;
  reason: string;
  duration: number;
  note: string;
};

export type DashboardFilters = {
  date: string;
  shift: string;
  machine: string;
  part: string;
};

export type ImportField =
  | "date"
  | "shift"
  | "machine"
  | "operator"
  | "part"
  | "target"
  | "actual"
  | "goodShots"
  | "offShots"
  | "operatorRejections"
  | "qaRejections";

export type ImportMapping = Record<ImportField, number | null>;

export type ImportIssue = {
  row: number;
  errors: string[];
};

export const IMPORT_FIELDS: { key: ImportField; label: string; required: boolean }[] = [
  { key: "date", label: "Production date", required: true },
  { key: "shift", label: "Shift", required: true },
  { key: "machine", label: "Machine", required: true },
  { key: "operator", label: "Operator", required: false },
  { key: "part", label: "Part", required: false },
  { key: "target", label: "Target", required: true },
  { key: "actual", label: "Actual", required: true },
  { key: "goodShots", label: "Good shots", required: false },
  { key: "offShots", label: "Off shots", required: false },
  { key: "operatorRejections", label: "Operator rejection", required: false },
  { key: "qaRejections", label: "QA rejection", required: false },
];

export const DEMO_DATE = "2026-11-23";

export const demoMachines: MachineSummary[] = [
  { id: "120t", name: "120T", tonnage: 120, status: "Running", oee: 78.4, clampingForce: "1,200 kN", platenSize: "620 × 620 mm", cycleTime: 22, furnaceTemp: 685, oilTemp: 46, dieCode: "DIE-PH-120" },
  { id: "150t", name: "150T", tonnage: 150, status: "Running", oee: 75.8, clampingForce: "1,500 kN", platenSize: "700 × 700 mm", cycleTime: 25, furnaceTemp: 690, oilTemp: 48, dieCode: "DIE-VB-150" },
  { id: "180t", name: "180T", tonnage: 180, status: "Running", oee: 74.2, clampingForce: "1,800 kN", platenSize: "780 × 780 mm", cycleTime: 28, furnaceTemp: 680, oilTemp: 47, dieCode: "DIE-BK-180" },
  { id: "420t-i", name: "420T-I", tonnage: 420, status: "Running", oee: 79.1, clampingForce: "4,200 kN", platenSize: "1,150 × 1,150 mm", cycleTime: 42, furnaceTemp: 705, oilTemp: 50, dieCode: "DIE-TC-420A" },
  { id: "420t-ii", name: "420T-II", tonnage: 420, status: "Idle", oee: 76.6, clampingForce: "4,200 kN", platenSize: "1,150 × 1,150 mm", cycleTime: 44, furnaceTemp: 700, oilTemp: 49, dieCode: "DIE-CB-420B" },
  { id: "800t", name: "800T", tonnage: 800, status: "Maintenance", oee: 68.8, clampingForce: "8,000 kN", platenSize: "1,550 × 1,550 mm", cycleTime: 65, furnaceTemp: 715, oilTemp: 52, dieCode: "DIE-GH-800" },
];

export const demoParts = ITEM_MASTER.map(partLabel);

export type ProductionFigureInput = {
  hourlyTarget: number;
  hours: number;
  /** Replaces hourly target × hours when the operator overrides target. */
  targetOverride: number | null;
  productionShots: number;
  actualShots: number;
  offShots: number;
  cavity: number;
  shotWeight: number;
};

export type ProductionFigures = {
  target: number;
  rejectedShots: number;
  quantity: number;
  rejectedQuantity: number;
  totalShotsAsPerDie: number;
  totalShotWeight: number;
};

export function roundProductionNumber(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export type DispositionInput = {
  entries: { quantity: number }[];
  startupOnShot: number;
  blowHoleCheck: number;
  proofMachining: number;
  concentricityCheck: number;
  reworkQuantity: number;
  ncQuantity: number;
  actualShots: number;
};

export type DispositionFigures = {
  reasonRejectionTotal: number;
  totalSacrifice: number;
  totalNC: number;
  actualPlusNC: number;
};

/**
 * Provisional disposition totals. Every input is in shots, the same unit as
 * Production Shots and Actual/OK Shots.
 *
 * Reason quantities are summed and stored beside rejected shots. They are not
 * deducted from rejected shots. Sacrifice is summed on its own and is also
 * not deducted from rejected shots.
 *
 * Total NC on one row is its rework quantity. NC quantity is stored and is not
 * added. Actual + NC on one row is that row's actual shots plus its rework.
 * Shift-item totals sum those rows. Sacrifice and reason-wise rejections stay out.
 */
export function calculateDisposition(input: DispositionInput): DispositionFigures {
  const reasonRejectionTotal = roundProductionNumber(
    input.entries.reduce((sum, entry) => sum + finiteOrZero(entry.quantity), 0),
  );
  const totalSacrifice = roundProductionNumber(
    finiteOrZero(input.startupOnShot) + finiteOrZero(input.blowHoleCheck)
    + finiteOrZero(input.proofMachining) + finiteOrZero(input.concentricityCheck),
  );
  const totalNC = roundProductionNumber(finiteOrZero(input.reworkQuantity));
  const actualPlusNC = roundProductionNumber(finiteOrZero(input.actualShots) + totalNC);
  return { reasonRejectionTotal, totalSacrifice, totalNC, actualPlusNC };
}

export function aggregateRejectionReasons(records: Pick<ProductionRecord, "rejectionEntries">[]): {
  reasonCode: string;
  label: string;
  quantity: number;
}[] {
  const totals = new Map<string, number>();
  records.forEach((record) => {
    (record.rejectionEntries ?? []).forEach((entry) => {
      if (!entry.reasonCode || !Number.isFinite(entry.quantity)) return;
      totals.set(entry.reasonCode, (totals.get(entry.reasonCode) ?? 0) + entry.quantity);
    });
  });
  return Array.from(totals.entries())
    .map(([reasonCode, quantity]) => ({
      reasonCode,
      label: rejectionReasonLabel(reasonCode),
      quantity: roundProductionNumber(quantity),
    }))
    .sort((a, b) => b.quantity - a.quantity || a.label.localeCompare(b.label));
}

export function validateRejectionEntries(entries: RejectionEntry[]): string | null {
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry.reasonCode.trim()) return "Each rejection row needs a reason code.";
    if (!Number.isFinite(entry.quantity) || entry.quantity < 0) return "Rejection quantities cannot be negative.";
    if (seen.has(entry.reasonCode)) return "Each reason code can only be used once.";
    seen.add(entry.reasonCode);
  }
  return null;
}

/** Shots stay in shot units. Quantity fields are parts (shots × cavity). */
export function calculateProductionFigures(input: ProductionFigureInput): ProductionFigures {
  const target = input.targetOverride == null
    ? roundProductionNumber(input.hourlyTarget)
    : input.targetOverride;
  const rejectedShots = roundProductionNumber(input.productionShots - input.actualShots);
  const quantity = roundProductionNumber(input.productionShots * input.cavity);
  const rejectedQuantity = roundProductionNumber(rejectedShots * input.cavity);
  const totalShotsAsPerDie = roundProductionNumber(input.productionShots + input.offShots);
  const totalShotWeight = roundProductionNumber(totalShotsAsPerDie * input.shotWeight);
  return { target, rejectedShots, quantity, rejectedQuantity, totalShotsAsPerDie, totalShotWeight };
}

/**
 * Clock minutes from a stored slot such as 07:00, or from an Excel hours cell
 * such as 07:01/08 or 22;01/23. The start of the range is the hour position.
 */
function clockMinutes(value: string): number | null {
  const match = /^(\d{1,2})[:;](\d{2})(?:\/(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours > 24 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Position of one hour inside its shift.
 * Shift A is 08:00–20:00. A historical 06:00 stored on Shift A stays before 08:00.
 * Shift B is 20:00–08:00. Hours before 08:00, including 06:00 and 07:00, follow midnight.
 * An Excel hours range is used when the row has no separate time slot.
 * A time with no shift keeps the previous rule: only hours before 06:00 move past midnight.
 */
export function plantSlotOrder(time: string, shift = "", hoursEntry = ""): number {
  const clock = clockMinutes(time) ?? clockMinutes(hoursEntry) ?? 0;
  const normalized = normalizeShift(shift);
  if (normalized === "Shift B" && clock < 8 * 60) return clock + 24 * 60;
  if (!normalized && clock < 6 * 60) return clock + 24 * 60;
  return clock;
}

function compareRecordId(a: string, b: string): number {
  const left = /-(\d+)$/.exec(a);
  const right = /-(\d+)$/.exec(b);
  if (left && right) {
    const leftNumber = Number(left[1]);
    const rightNumber = Number(right[1]);
    if (leftNumber !== rightNumber) return leftNumber - rightNumber;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

export type ShiftShotBalance = {
  date: string;
  shift: string;
  machineId: string;
  machine: string;
  productionShots: number;
  /** One counter for the shift. Null when no hour slot recorded a counter. */
  machineCounterShots: number | null;
  /**
   * Total production shots − the single shift counter.
   * Positive is excess. Negative is shortage. Null when the shift has no counter.
   */
  shortageExcess: number | null;
};

type ShiftBalanceRecord = Pick<
  ProductionRecord,
  "id" | "date" | "time" | "shift" | "machineId" | "machine" | "productionShots" | "actual" | "machineCounterShots"
> & { hoursEntry?: string };

export function shiftGroupKey(record: Pick<ProductionRecord, "date" | "shift" | "machineId">): string {
  return `${record.date}|${record.shift}|${record.machineId}`;
}

/**
 * Shortage/excess = shift total production − one shift-end machine counter.
 * The shift is one date, machine, and shift. Both shifts are not added together.
 * Hourly production shots are added, including every item run in that shift.
 * The counter is not split across item codes. When more than one hour stores a
 * counter, only the latest plant-day slot is used so the same reading is not counted twice.
 */
export function shiftShotBalances(records: ShiftBalanceRecord[]): ShiftShotBalance[] {
  const groups = new Map<string, ShiftBalanceRecord[]>();
  records.forEach((record) => {
    const key = shiftGroupKey(record);
    const list = groups.get(key);
    if (list) list.push(record);
    else groups.set(key, [record]);
  });

  return Array.from(groups.values()).map((group) => {
    const first = group[0];
    if (!first) {
      return {
        date: "",
        shift: "",
        machineId: "",
        machine: "",
        productionShots: 0,
        machineCounterShots: null,
        shortageExcess: null,
      };
    }
    const productionShots = roundProductionNumber(
      group.reduce((sum, record) => sum + (record.productionShots ?? record.actual ?? 0), 0),
    );
    const withCounter = group
      .filter((record) => typeof record.machineCounterShots === "number" && Number.isFinite(record.machineCounterShots))
      .sort((a, b) => plantSlotOrder(a.time, a.shift, a.hoursEntry) - plantSlotOrder(b.time, b.shift, b.hoursEntry) || compareRecordId(a.id, b.id));
    const counterRecord = withCounter[withCounter.length - 1];
    const machineCounterShots = counterRecord?.machineCounterShots ?? null;
    const shortageExcess = machineCounterShots == null
      ? null
      : roundProductionNumber(productionShots - machineCounterShots);
    return {
      date: first.date,
      shift: first.shift,
      machineId: first.machineId,
      machine: first.machine,
      productionShots,
      machineCounterShots,
      shortageExcess,
    };
  });
}

export function shortageExcessFor(records: ShiftBalanceRecord[], record: ShiftBalanceRecord): number | null {
  const match = shiftShotBalances(records).find((row) => shiftGroupKey(row) === shiftGroupKey(record));
  return match?.shortageExcess ?? null;
}

/**
 * Visible rows choose which date, shift, and machine are in scope.
 * The balance itself uses every saved row of those groups, so an item filter
 * cannot compare one item's shots with the full shift counter.
 */
function recordsForShiftBalance<T extends ShiftBalanceRecord>(visible: T[], complete: T[]): T[] {
  const keys = new Set(visible.map((record) => shiftGroupKey(record)));
  const matched = complete.filter((record) => keys.has(shiftGroupKey(record)));
  const seen = new Set(matched.map((record) => record.id));
  const extras = visible.filter((record) => !seen.has(record.id));
  return extras.length > 0 ? [...matched, ...extras] : matched;
}

/** Sums each date/shift/machine balance once. Null when no shift has a counter. */
export function summedShiftShortage<T extends ShiftBalanceRecord>(
  visible: T[],
  complete: T[] = visible,
): number | null {
  const known = shiftShotBalances(recordsForShiftBalance(visible, complete))
    .filter((row) => row.shortageExcess != null);
  if (known.length === 0) return null;
  return roundProductionNumber(known.reduce((sum, row) => sum + (row.shortageExcess ?? 0), 0));
}

export type SummedShiftMachineCounters = {
  total: number | null;
  shiftsWithCounter: number;
  shiftsWithoutCounter: number;
};

/** Sums one latest valid machine counter per visible shift group; missing counters remain absent. */
export function summedShiftMachineCounters<T extends ShiftBalanceRecord>(
  visible: T[],
  complete: T[] = visible,
): SummedShiftMachineCounters {
  const balances = shiftShotBalances(recordsForShiftBalance(visible, complete));
  const withCounter = balances.filter((row) => row.machineCounterShots != null);
  return {
    total: withCounter.length > 0
      ? roundProductionNumber(withCounter.reduce((sum, row) => sum + (row.machineCounterShots ?? 0), 0))
      : null,
    shiftsWithCounter: withCounter.length,
    shiftsWithoutCounter: balances.length - withCounter.length,
  };
}

export type ShiftItemTotal = {
  date: string;
  shift: string;
  machineId: string;
  machine: string;
  itemCode: string;
  totalProduction: number;
  totalActual: number;
  totalRejections: number;
  /** Null when total production is zero. */
  rejectionPct: number | null;
  totalOffShots: number;
  totalNC: number;
  actualPlusNC: number;
};

/** Date, machine, shift, and item stay separate. Shift A and Shift B are not one group. */
export function shiftItemGroupKey(
  record: Pick<ProductionRecord, "date" | "shift" | "machineId" | "itemCode"> & { part?: string },
): string {
  const item = (record.itemCode || record.part || "").trim();
  return `${record.date}|${record.shift}|${record.machineId}|${item}`;
}

export function recordProductionShots(record: Pick<ProductionRecord, "productionShots" | "actual">): number {
  return finiteOrZero(record.productionShots ?? record.actual);
}

/** No. of Quantity for one record: production shots × cavity, using the saved or matched cavity. */
export function recordProductionQuantity(
  record: Pick<ProductionRecord, "productionShots" | "actual" | "cavity" | "itemCode" | "part" | "quantity">,
): number {
  const cavity = record.cavity ?? matchItem(record.itemCode || record.part)?.cavity;
  return typeof cavity === "number" && Number.isFinite(cavity)
    ? roundProductionNumber(recordProductionShots(record) * cavity)
    : finiteOrZero(record.quantity);
}

export function recordActualShots(record: Pick<ProductionRecord, "actualShots" | "goodShots">): number {
  if (typeof record.actualShots === "number" && Number.isFinite(record.actualShots)) return record.actualShots;
  return finiteOrZero(record.goodShots);
}

/** Blank rejection % when production is zero or either figure is not a number. */
export function rejectionPercent(totalRejections: number, totalProduction: number): number | null {
  if (!Number.isFinite(totalProduction) || totalProduction === 0) return null;
  if (!Number.isFinite(totalRejections)) return null;
  return Number(((totalRejections / totalProduction) * 100).toFixed(1));
}

/**
 * Totals for one date, machine, shift, and item code.
 * Missing shot fields count as zero. Rejection % is blank when production is zero.
 * Total NC is the sum of rework quantity. NC quantity is not included.
 */
export function shiftItemTotals(records: ProductionRecord[]): ShiftItemTotal[] {
  const groups = new Map<string, ProductionRecord[]>();
  records.forEach((record) => {
    const key = shiftItemGroupKey(record);
    const list = groups.get(key);
    if (list) list.push(record);
    else groups.set(key, [record]);
  });

  return Array.from(groups.values()).map((group) => {
    const first = group[0];
    const totalProduction = roundProductionNumber(group.reduce((sum, record) => sum + recordProductionShots(record), 0));
    const totalActual = roundProductionNumber(group.reduce((sum, record) => sum + recordActualShots(record), 0));
    const totalRejections = roundProductionNumber(group.reduce((sum, record) => sum + rejectionCount(record), 0));
    const totalOffShots = roundProductionNumber(group.reduce((sum, record) => sum + finiteOrZero(record.offShots), 0));
    const totalNC = roundProductionNumber(group.reduce((sum, record) => sum + finiteOrZero(record.reworkQuantity), 0));
    return {
      date: first?.date ?? "",
      shift: first?.shift ?? "",
      machineId: first?.machineId ?? "",
      machine: first?.machine ?? "",
      itemCode: (first?.itemCode || first?.part || "").trim(),
      totalProduction,
      totalActual,
      totalRejections,
      rejectionPct: rejectionPercent(totalRejections, totalProduction),
      totalOffShots,
      totalNC,
      actualPlusNC: roundProductionNumber(totalActual + totalNC),
    };
  });
}

/** Sums Actual + NC once per date, machine, shift, and item group. */
export function summedActualPlusNC(records: ProductionRecord[]): number {
  return roundProductionNumber(shiftItemTotals(records).reduce((sum, row) => sum + row.actualPlusNC, 0));
}

export function shiftItemTotalFor(
  records: ProductionRecord[],
  record: Pick<ProductionRecord, "date" | "shift" | "machineId" | "itemCode"> & { part?: string },
): ShiftItemTotal | null {
  return shiftItemTotals(records).find((row) => shiftItemGroupKey(row) === shiftItemGroupKey(record)) ?? null;
}

function finiteOrZero(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Idle minutes from the filled October workbook, on every machine sheet:
 * (target − production shots − off shots) × 60 / target.
 *
 * Hours are not part of this formula. The result can be negative when shots
 * pass the target. A target of zero is left blank because the workbook divides
 * by the target.
 */
export function estimateDowntimeMinutes(input: {
  hours: number | null;
  target: number;
  productionShots: number;
  offShots: number;
}): number | null {
  if (!Number.isFinite(input.target) || input.target <= 0) return null;
  if (!Number.isFinite(input.productionShots) || !Number.isFinite(input.offShots)) return null;
  return roundProductionNumber(((input.target - (input.productionShots + input.offShots)) * 60) / input.target);
}

/** Display-only. Stored minutes and Excel values are not changed. */
export function formatIdleHours(minutes: number): string {
  if (!Number.isFinite(minutes)) return "—";
  const sign = minutes < 0 ? "-" : "";
  const total = Math.round(Math.abs(minutes));
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) return `${sign}${mins} min`;
  const hourLabel = hours === 1 ? "hr" : "hrs";
  if (mins === 0) return `${sign}${hours} ${hourLabel}`;
  return `${sign}${hours} ${hourLabel} ${mins} min`;
}

export type EstimatedDowntimeRow = {
  id: string;
  date: string;
  time: string;
  shift: string;
  machineId: string;
  machine: string;
  idleCode: string;
  idleReason: string;
  estimatedDowntimeMinutes: number;
};

/** Rows come only from saved idle codes or saved estimates. Records with neither are omitted. */
export function estimatedDowntimeFromRecords(records: ProductionRecord[]): EstimatedDowntimeRow[] {
  const rows: EstimatedDowntimeRow[] = [];
  records.forEach((record) => {
    const minutes = record.estimatedDowntimeMinutes;
    const hasCode = Boolean(record.idleCode);
    const hasMinutes = typeof minutes === "number" && Number.isFinite(minutes);
    if (!hasCode && !hasMinutes) return;
    rows.push({
      id: record.id,
      date: record.date,
      time: record.time,
      shift: record.shift,
      machineId: record.machineId,
      machine: record.machine,
      idleCode: record.idleCode ?? "",
      idleReason: record.idleReason || idleReasonForCode(record.idleCode ?? "") || "Not coded",
      estimatedDowntimeMinutes: hasMinutes ? minutes : 0,
    });
  });
  return rows.sort((a, b) => b.date.localeCompare(a.date) || plantSlotOrder(b.time, b.shift) - plantSlotOrder(a.time, a.shift));
}

/** Cycles counted toward plunger life: production shots plus off shots. */
export function plungerShotCount(record: Pick<ProductionRecord, "productionShots" | "actual" | "offShots">): number {
  return (record.productionShots ?? record.actual ?? 0) + (record.offShots ?? 0);
}

function shiftRank(shift: string | undefined): number {
  const normalized = normalizeShift(shift ?? "");
  if (normalized === "Shift A") return 0;
  if (normalized === "Shift B") return 1;
  return 2;
}

function comparePlantOrder(
  a: Pick<ProductionRecord, "date" | "time" | "id"> & { shift?: string; hoursEntry?: string },
  b: Pick<ProductionRecord, "date" | "time" | "id"> & { shift?: string; hoursEntry?: string },
): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const rank = shiftRank(a.shift) - shiftRank(b.shift);
  if (rank !== 0) return rank;
  const slot = plantSlotOrder(a.time, a.shift, a.hoursEntry) - plantSlotOrder(b.time, b.shift, b.hoursEntry);
  if (slot !== 0) return slot;
  return compareRecordId(a.id, b.id);
}

/** Latest manual opening saved for the machine. Null when nobody has entered one. */
export function latestPlungerOpening(records: ProductionRecord[], machineId: string): number | null {
  const corrections = records
    .filter((record) => record.machineId === machineId
      && typeof record.plungerOpeningBalance === "number"
      && Number.isFinite(record.plungerOpeningBalance))
    .sort(comparePlantOrder);
  const latest = corrections[corrections.length - 1];
  return latest?.plungerOpeningBalance ?? null;
}

/**
 * Plunger life walks one machine in plant order. An opening balance applies
 * from the record where it was entered, then that record's production and off
 * shots are added. A later opening does not rewrite earlier records.
 * Marking the plunger changed does not reset the total. No opening starts at zero.
 */
export function plungerLifeByRecordId(records: ProductionRecord[]): Map<string, number> {
  const byMachine = new Map<string, ProductionRecord[]>();
  records.forEach((record) => {
    const list = byMachine.get(record.machineId);
    if (list) list.push(record);
    else byMachine.set(record.machineId, [record]);
  });

  const life = new Map<string, number>();
  byMachine.forEach((machineRecords) => {
    const ordered = [...machineRecords].sort(comparePlantOrder);
    let running = 0;
    ordered.forEach((record) => {
      if (typeof record.plungerOpeningBalance === "number" && Number.isFinite(record.plungerOpeningBalance)) {
        running = record.plungerOpeningBalance;
      }
      running = roundProductionNumber(running + plungerShotCount(record));
      life.set(record.id, running);
    });
  });
  return life;
}

/**
 * Stored formula wins. Older records keep the operator/QA figures they already have.
 * New records do not invent that split.
 */
export function hasStoredRejection(record: Pick<ProductionRecord, "rejectedShots" | "operatorRejections" | "qaRejections">): boolean {
  return typeof record.rejectedShots === "number"
    || typeof record.operatorRejections === "number"
    || typeof record.qaRejections === "number";
}

export function rejectionCount(record: Pick<ProductionRecord, "rejectedShots" | "operatorRejections" | "qaRejections">): number {
  if (typeof record.rejectedShots === "number" && Number.isFinite(record.rejectedShots)) {
    return record.rejectedShots;
  }
  return (record.operatorRejections ?? 0) + (record.qaRejections ?? 0);
}

/** Production shots minus Actual/OK shots. This is not the stored rejection. */
export function calculatedRejectionShots(
  record: Pick<ProductionRecord, "productionShots" | "actual" | "actualShots" | "goodShots">,
): number | null {
  const production = record.productionShots ?? record.actual;
  const actual = record.actualShots ?? record.goodShots;
  if (typeof production !== "number" || typeof actual !== "number") return null;
  if (!Number.isFinite(production) || !Number.isFinite(actual)) return null;
  return roundProductionNumber(production - actual);
}

/**
 * A new row stores the calculated rejection.
 * A manual row stores the current production-minus-Actual/OK figure on every save.
 * Imported and demo rows keep the rejection already stored, including zero and a blank cell.
 */
export function rejectionFieldsForSave(
  existing: (Pick<ProductionRecord, "rejectedShots" | "operatorRejections" | "qaRejections"> & {
    source?: ProductionRecord["source"];
  }) | null,
  calculatedRejectedShots: number,
): Partial<Pick<ProductionRecord, "rejectedShots" | "operatorRejections" | "qaRejections">> {
  if (existing && existing.source !== "manual") return {};
  if (existing?.source === "manual") return { rejectedShots: calculatedRejectedShots };
  return {
    rejectedShots: calculatedRejectedShots,
    operatorRejections: 0,
    qaRejections: 0,
  };
}

/**
 * Keeps an operator or QA figure only when that row already has one, or when a
 * new row stores the explicit zero split. A blank imported cell stays blank.
 */
export function operatorQaFieldsForSave(
  existing: { operatorRejections?: number; qaRejections?: number } | null,
  stored: { operatorRejections?: number; qaRejections?: number },
): { operatorRejections?: number; qaRejections?: number } {
  const operatorRejections = typeof stored.operatorRejections === "number"
    ? stored.operatorRejections
    : typeof existing?.operatorRejections === "number"
      ? existing.operatorRejections
      : undefined;
  const qaRejections = typeof stored.qaRejections === "number"
    ? stored.qaRejections
    : typeof existing?.qaRejections === "number"
      ? existing.qaRejections
      : undefined;
  return {
    ...(typeof operatorRejections === "number" ? { operatorRejections } : {}),
    ...(typeof qaRejections === "number" ? { qaRejections } : {}),
  };
}

/** Fills item-master fields and shot aliases. Does not rewrite stored counts or targets. */
export function hydrateRecordMetadata(record: ProductionRecord): ProductionRecord {
  const item = matchItem(record.itemCode || record.part);
  const next: ProductionRecord = {
    ...record,
    productionShots: record.productionShots ?? record.actual,
    actualShots: record.actualShots ?? record.goodShots,
    shiftSupervisor: record.shiftSupervisor ?? "",
  };
  const itemCode = record.itemCode || item?.itemCode;
  const partName = record.partName || item?.partName;
  if (itemCode) next.itemCode = itemCode;
  if (partName) next.partName = partName;
  const shotWeight = record.shotWeight ?? item?.shotWeight;
  const castingWeight = record.castingWeight ?? item?.castingWeight;
  const cavity = record.cavity ?? item?.cavity;
  const hourlyTarget = record.hourlyTarget ?? item?.hourlyTarget;
  if (shotWeight != null) next.shotWeight = shotWeight;
  if (castingWeight != null) next.castingWeight = castingWeight;
  if (cavity != null) next.cavity = cavity;
  if (hourlyTarget != null) next.hourlyTarget = hourlyTarget;
  return next;
}

export function assertStorableRecord(record: Partial<ProductionRecord>): void {
  const checks: [string, number | undefined][] = [
    ["Hours", record.hours],
    ["Off shots", record.offShots],
    ["Production shots", record.productionShots ?? record.actual],
    ["Actual shots", record.actualShots ?? record.goodShots],
    ["Machine counter shots", record.machineCounterShots],
    ["Target", record.target],
    ["Rejected shots", record.rejectedShots],
    ["Operator rejections", record.operatorRejections],
    ["QA rejections", record.qaRejections],
    ["Shot weight", record.shotWeight],
    ["Casting weight", record.castingWeight],
    ["Cavity", record.cavity],
    ["Hourly target", record.hourlyTarget],
    ["Startup on shot", record.startupOnShot],
    ["Blow hole check", record.blowHoleCheck],
    ["Proof machining", record.proofMachining],
    ["Concentricity check", record.concentricityCheck],
    ["Rework quantity", record.reworkQuantity],
    ["NC quantity", record.ncQuantity],
    ["Reason rejection total", record.reasonRejectionTotal],
    ["Die coat", record.dieCoatLitres],
    ["Shot beads", record.shotBeadsKg],
    ["Estimated downtime", record.estimatedDowntimeMinutes],
  ];
  if (record.rejectionEntries) {
    for (const entry of record.rejectionEntries) {
      checks.push([`Rejection ${entry.reasonCode || "reason"}`, entry.quantity]);
    }
    const entryError = validateRejectionEntries(record.rejectionEntries);
    if (entryError) throw new Error(entryError);
  }
  for (const [label, value] of checks) {
    if (value == null) continue;
    if (!Number.isFinite(value)) {
      throw new Error(`${label} must be a finite number.`);
    }
    // Estimated downtime uses (target − production − off) × 60 / target and may be negative.
    if (label === "Estimated downtime") continue;
    if (value < 0) {
      throw new Error(`${label} must be a finite, non-negative number.`);
    }
  }
  const production = record.productionShots ?? record.actual;
  const actual = record.actualShots ?? record.goodShots;
  if (production != null && actual != null && actual > production) {
    throw new Error("Actual/OK shots cannot exceed production shots.");
  }
}

export const demoProductionRecords: ProductionRecord[] = [
  // 2026-11-23 - Shift A
  { id: "d-01", date: "2026-11-23", time: "06:00", machineId: "120t", machine: "120T", operator: "Dhruv Patel", part: "HPDC-PH-101 (Pump Housing)", shift: "Shift A", target: 2000, actual: 1880, goodShots: 1796, offShots: 36, operatorRejections: 29, qaRejections: 19, source: "demo" },
  { id: "d-02", date: "2026-11-23", time: "08:00", machineId: "150t", machine: "150T", operator: "Kavita Rao", part: "HPDC-VB-204 (Valve Body)", shift: "Shift A", target: 2100, actual: 1940, goodShots: 1858, offShots: 31, operatorRejections: 30, qaRejections: 21, source: "demo" },
  { id: "d-03", date: "2026-11-23", time: "10:00", machineId: "180t", machine: "180T", operator: "Aman Verma", part: "HPDC-BK-402 (Bracket 4B)", shift: "Shift A", target: 2300, actual: 2140, goodShots: 2056, offShots: 33, operatorRejections: 30, qaRejections: 21, source: "demo" },
  { id: "d-04", date: "2026-11-23", time: "12:00", machineId: "420t-i", machine: "420T-I", operator: "Priya Shah", part: "HPDC-TC-801 (Transmission Case)", shift: "Shift A", target: 3500, actual: 3290, goodShots: 3136, offShots: 54, operatorRejections: 61, qaRejections: 39, source: "demo" },
  { id: "d-05", date: "2026-11-23", time: "14:00", machineId: "420t-ii", machine: "420T-II", operator: "Rajesh Kumar", part: "HPDC-CB-505 (Cylinder Block)", shift: "Shift A", target: 3500, actual: 3390, goodShots: 3248, offShots: 45, operatorRejections: 58, qaRejections: 39, source: "demo" },
  { id: "d-06", date: "2026-11-23", time: "16:00", machineId: "800t", machine: "800T", operator: "Sunil Sharma", part: "HPDC-GH-303 (Gear Housing)", shift: "Shift A", target: 4500, actual: 4130, goodShots: 3935, offShots: 68, operatorRejections: 74, qaRejections: 53, source: "demo" },
  // 2026-11-23 - Shift B
  { id: "d-07", date: "2026-11-23", time: "18:00", machineId: "120t", machine: "120T", operator: "Aman Verma", part: "HPDC-PH-101 (Pump Housing)", shift: "Shift B", target: 1500, actual: 1435, goodShots: 1360, offShots: 30, operatorRejections: 28, qaRejections: 17, source: "demo" },
  { id: "d-08", date: "2026-11-23", time: "20:00", machineId: "150t", machine: "150T", operator: "Priya Shah", part: "HPDC-VB-204 (Valve Body)", shift: "Shift B", target: 1800, actual: 1710, goodShots: 1641, offShots: 24, operatorRejections: 27, qaRejections: 18, source: "demo" },
  { id: "d-09", date: "2026-11-23", time: "22:00", machineId: "180t", machine: "180T", operator: "Dhruv Patel", part: "HPDC-BK-402 (Bracket 4B)", shift: "Shift B", target: 2200, actual: 2068, goodShots: 1983, offShots: 33, operatorRejections: 32, qaRejections: 20, source: "demo" },
  { id: "d-10", date: "2026-11-23", time: "00:00", machineId: "420t-i", machine: "420T-I", operator: "Kavita Rao", part: "HPDC-TC-801 (Transmission Case)", shift: "Shift B", target: 3300, actual: 3138, goodShots: 3008, offShots: 51, operatorRejections: 50, qaRejections: 29, source: "demo" },
  { id: "d-11", date: "2026-11-23", time: "02:00", machineId: "420t-ii", machine: "420T-II", operator: "Rajesh Kumar", part: "HPDC-CB-505 (Cylinder Block)", shift: "Shift B", target: 3200, actual: 3125, goodShots: 2998, offShots: 48, operatorRejections: 48, qaRejections: 31, source: "demo" },
  { id: "d-12", date: "2026-11-23", time: "04:00", machineId: "800t", machine: "800T", operator: "Sunil Sharma", part: "HPDC-GH-303 (Gear Housing)", shift: "Shift B", target: 4000, actual: 3714, goodShots: 3551, offShots: 58, operatorRejections: 62, qaRejections: 43, source: "demo" },
  // 2026-11-22 - Previous Day records
  { id: "d-13", date: "2026-11-22", time: "06:00", machineId: "120t", machine: "120T", operator: "Dhruv Patel", part: "HPDC-PH-101 (Pump Housing)", shift: "Shift A", target: 2000, actual: 1910, goodShots: 1830, offShots: 32, operatorRejections: 26, qaRejections: 22, source: "demo" },
  { id: "d-14", date: "2026-11-22", time: "08:00", machineId: "150t", machine: "150T", operator: "Kavita Rao", part: "HPDC-VB-204 (Valve Body)", shift: "Shift A", target: 2100, actual: 1980, goodShots: 1895, offShots: 35, operatorRejections: 28, qaRejections: 22, source: "demo" },
  { id: "d-15", date: "2026-11-22", time: "10:00", machineId: "180t", machine: "180T", operator: "Aman Verma", part: "HPDC-BK-402 (Bracket 4B)", shift: "Shift A", target: 2300, actual: 2180, goodShots: 2090, offShots: 38, operatorRejections: 31, qaRejections: 21, source: "demo" },
  { id: "d-16", date: "2026-11-22", time: "12:00", machineId: "420t-i", machine: "420T-I", operator: "Priya Shah", part: "HPDC-TC-801 (Transmission Case)", shift: "Shift A", target: 3500, actual: 3340, goodShots: 3190, offShots: 56, operatorRejections: 55, qaRejections: 39, source: "demo" },
  { id: "d-17", date: "2026-11-22", time: "14:00", machineId: "420t-ii", machine: "420T-II", operator: "Rajesh Kumar", part: "HPDC-CB-505 (Cylinder Block)", shift: "Shift A", target: 3500, actual: 3410, goodShots: 3270, offShots: 48, operatorRejections: 52, qaRejections: 40, source: "demo" },
  { id: "d-18", date: "2026-11-22", time: "16:00", machineId: "800t", machine: "800T", operator: "Sunil Sharma", part: "HPDC-GH-303 (Gear Housing)", shift: "Shift A", target: 4500, actual: 4210, goodShots: 4015, offShots: 70, operatorRejections: 72, qaRejections: 53, source: "demo" },
  // 2026-11-21 - Earlier Day records
  { id: "d-19", date: "2026-11-21", time: "06:00", machineId: "120t", machine: "120T", operator: "Dhruv Patel", part: "HPDC-PH-101 (Pump Housing)", shift: "Shift A", target: 2000, actual: 1850, goodShots: 1765, offShots: 35, operatorRejections: 31, qaRejections: 19, source: "demo" },
  { id: "d-20", date: "2026-11-21", time: "08:00", machineId: "150t", machine: "150T", operator: "Kavita Rao", part: "HPDC-VB-204 (Valve Body)", shift: "Shift A", target: 2100, actual: 1920, goodShots: 1835, offShots: 34, operatorRejections: 29, qaRejections: 22, source: "demo" },
  { id: "d-21", date: "2026-11-21", time: "10:00", machineId: "180t", machine: "180T", operator: "Aman Verma", part: "HPDC-BK-402 (Bracket 4B)", shift: "Shift A", target: 2300, actual: 2110, goodShots: 2025, offShots: 36, operatorRejections: 28, qaRejections: 21, source: "demo" },
  { id: "d-22", date: "2026-11-21", time: "12:00", machineId: "420t-i", machine: "420T-I", operator: "Priya Shah", part: "HPDC-TC-801 (Transmission Case)", shift: "Shift A", target: 3500, actual: 3260, goodShots: 3110, offShots: 52, operatorRejections: 59, qaRejections: 39, source: "demo" },
  { id: "d-23", date: "2026-11-21", time: "14:00", machineId: "420t-ii", machine: "420T-II", operator: "Rajesh Kumar", part: "HPDC-CB-505 (Cylinder Block)", shift: "Shift A", target: 3500, actual: 3370, goodShots: 3225, offShots: 46, operatorRejections: 56, qaRejections: 43, source: "demo" },
  { id: "d-24", date: "2026-11-21", time: "16:00", machineId: "800t", machine: "800T", operator: "Sunil Sharma", part: "HPDC-GH-303 (Gear Housing)", shift: "Shift A", target: 4500, actual: 4090, goodShots: 3895, offShots: 65, operatorRejections: 76, qaRejections: 54, source: "demo" },
];

export const demoDowntimeEvents: DowntimeEvent[] = [
  // Realistic reasons: die setup, die problems, preheating, spray gun problems, power cuts, hydraulic fault, planned maintenance
  { id: "dt-01", date: "2026-11-23", time: "06:40", shift: "Shift A", machineId: "120t", machine: "120T", reason: "Die Setup", duration: 35, note: "Tool clamp alignment & pre-test" },
  { id: "dt-02", date: "2026-11-23", time: "09:15", shift: "Shift A", machineId: "120t", machine: "120T", reason: "Preheating", duration: 25, note: "Die temperature stabilization" },
  { id: "dt-03", date: "2026-11-23", time: "08:25", shift: "Shift A", machineId: "150t", machine: "150T", reason: "Spray Gun Problems", duration: 40, note: "Nozzle clogging and flow calibration" },
  { id: "dt-04", date: "2026-11-23", time: "21:10", shift: "Shift B", machineId: "150t", machine: "150T", reason: "Die Problems", duration: 28, note: "Flash on parting line & core pin check" },
  { id: "dt-05", date: "2026-11-23", time: "11:35", shift: "Shift A", machineId: "180t", machine: "180T", reason: "Hydraulic Fault", duration: 45, note: "Hydraulic line pressure drop" },
  { id: "dt-06", date: "2026-11-23", time: "23:20", shift: "Shift B", machineId: "180t", machine: "180T", reason: "Power Cut", duration: 20, note: "Grid voltage fluctuation trip" },
  { id: "dt-07", date: "2026-11-23", time: "13:10", shift: "Shift A", machineId: "420t-i", machine: "420T-I", reason: "Preheating", duration: 30, note: "Holding furnace reheat cycle" },
  { id: "dt-08", date: "2026-11-23", time: "00:45", shift: "Shift B", machineId: "420t-i", machine: "420T-I", reason: "Spray Gun Problems", duration: 22, note: "Air-lubricant ratio adjustment" },
  { id: "dt-09", date: "2026-11-23", time: "15:20", shift: "Shift A", machineId: "420t-ii", machine: "420T-II", reason: "Die Problems", duration: 55, note: "Stuck casting in moving die half" },
  { id: "dt-10", date: "2026-11-23", time: "03:20", shift: "Shift B", machineId: "420t-ii", machine: "420T-II", reason: "Die Setup", duration: 45, note: "Insert changeover for block type B" },
  { id: "dt-11", date: "2026-11-23", time: "16:30", shift: "Shift A", machineId: "800t", machine: "800T", reason: "Power Cut", duration: 35, note: "Main feeder line breaker trip" },
  { id: "dt-12", date: "2026-11-23", time: "05:10", shift: "Shift B", machineId: "800t", machine: "800T", reason: "Hydraulic Fault", duration: 60, note: "Accumulator pressure seal leak" },
  // Previous day downtime
  { id: "dt-13", date: "2026-11-22", time: "07:15", shift: "Shift A", machineId: "120t", machine: "120T", reason: "Die Setup", duration: 30, note: "Morning run preparation" },
  { id: "dt-14", date: "2026-11-22", time: "11:00", shift: "Shift A", machineId: "150t", machine: "150T", reason: "Preheating", duration: 20, note: "Die preheat cycle" },
  { id: "dt-15", date: "2026-11-22", time: "14:30", shift: "Shift A", machineId: "420t-i", machine: "420T-I", reason: "Die Problems", duration: 40, note: "Ejector pin friction" },
  { id: "dt-16", date: "2026-11-21", time: "09:00", shift: "Shift A", machineId: "180t", machine: "180T", reason: "Spray Gun Problems", duration: 25, note: "Lube nozzle service" },
  { id: "dt-17", date: "2026-11-21", time: "13:45", shift: "Shift A", machineId: "800t", machine: "800T", reason: "Power Cut", duration: 15, note: "Substation switchover" },
];

export const defaultFilters: DashboardFilters = { date: "all", shift: "all", machine: "all", part: "all" };

/** Maps A/a/Shift A and B/b/Shift B to the labels already stored on records. Other text is only trimmed. */
export function normalizeShift(value: string): string {
  const compact = value.trim().replace(/\s+/g, " ");
  const key = compact.toLowerCase();
  if (key === "a" || key === "shift a") return "Shift A";
  if (key === "b" || key === "shift b") return "Shift B";
  return compact;
}

export const SACRIFICE_TYPES = [
  { field: "startupOnShot", label: "Startup on Shot" },
  { field: "blowHoleCheck", label: "Blow Hole Check" },
  { field: "proofMachining", label: "Proof Machining" },
  { field: "concentricityCheck", label: "Concentricity Check" },
] as const;

export type SacrificeField = (typeof SACRIFICE_TYPES)[number]["field"];

export type HourSlot = { value: string; label: string };

function clockLabel(totalMinutes: number): string {
  const day = 24 * 60;
  const normalized = ((totalMinutes % day) + day) % day;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** One-hour label such as 23:00–00:00. The stored record value stays the start time. */
export function hourSlotLabel(start: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(start.trim());
  if (!match) return start;
  const begin = Number(match[1]) * 60 + Number(match[2]);
  if (!Number.isFinite(begin)) return start;
  return `${clockLabel(begin)}–${clockLabel(begin + 60)}`;
}

/** Shift A is 08:00–20:00. Shift B is 20:00–08:00, crossing midnight. Other shifts have no generated slots. */
export function hourSlotsForShift(shift: string): HourSlot[] {
  const normalized = normalizeShift(shift);
  const start = normalized === "Shift A" ? 8 * 60 : normalized === "Shift B" ? 20 * 60 : null;
  if (start == null) return [];
  return Array.from({ length: 12 }, (_, index) => {
    const begin = start + index * 60;
    return { value: clockLabel(begin), label: `${clockLabel(begin)}–${clockLabel(begin + 60)}` };
  });
}

/**
 * Names already stored on production records, plus the October 120T changeover list.
 * The item master has no supervisor list, so no extra names are added.
 */
export function knownShiftSupervisors(records: Pick<ProductionRecord, "shiftSupervisor">[]): string[] {
  const names = new Set<string>();
  DIE_CHANGEOVER_120T.forEach((row) => {
    const name = row.supervisor.trim();
    if (name) names.add(name);
  });
  records.forEach((record) => {
    const name = record.shiftSupervisor?.trim() ?? "";
    if (name) names.add(name);
  });
  return Array.from(names).sort((a, b) => a.localeCompare(b));
}

export function filterProductionRecords(
  records: ProductionRecord[],
  filters: DashboardFilters,
): ProductionRecord[] {
  return records.filter((record) => {
    return (
      matchesDateFilter(record.date, filters.date) &&
      (filters.shift === "all" || normalizeShift(record.shift) === normalizeShift(filters.shift)) &&
      (filters.machine === "all" || record.machineId === filters.machine) &&
      (filters.part === "all" || record.part === filters.part)
    );
  });
}

export function filterDowntimeEvents(
  events: DowntimeEvent[],
  filters: DashboardFilters,
): DowntimeEvent[] {
  return events.filter((event) => {
    return (
      matchesDateFilter(event.date, filters.date) &&
      (filters.shift === "all" || normalizeShift(event.shift) === normalizeShift(filters.shift)) &&
      (filters.machine === "all" || event.machineId === filters.machine)
    );
  });
}

/**
 * Manual and demo rows are keyed by the saved time slot. Workbook rows leave
 * that slot blank, so the normalized Excel hours range (for example 08:01/09)
 * is included only then. A filled time slot keeps the original key.
 */
export function getRecordIdentity(record: {
  date: string;
  shift: string;
  machineId?: string;
  machine?: string;
  time?: string;
  part?: string;
  hoursEntry?: string;
}): string {
  const d = (record.date || "").trim();
  const s = (record.shift || "").trim().toLowerCase();
  const m = ((record.machineId || (record.machine ? machineIdFromName(record.machine) : "")) || "").trim().toLowerCase();
  const t = (record.time || "").trim().toLowerCase();
  const p = (record.part || "").trim().toLowerCase();
  const base = `${d}|${s}|${m}|${t}|${p}`;
  if (t) return base;
  return `${base}|${parseHoursEntry(record.hoursEntry ?? "").entry.toLowerCase()}`;
}

export type CalculatedKPIs = {
  totalProduction: number;
  productionTarget: number;
  achievementPct: number;
  /** Unknown until client-approved planned time and measured run time are supplied. */
  plannedProductionMinutes: number | null;
  operatingMinutes: number | null;
  totalDowntimeMinutes: number;
  availabilityPct: number;
  performancePct: number;
  qualityPct: number;
  oeePct: number;
  totalRejections: number;
  goodShots: number;
  offShots: number;
  operatorRejections: number;
  qaRejections: number;
  rejectionRate: number;
  /** Saved estimates from production records. Not measured downtime, and not used in OEE. */
  estimatedDowntimeMinutes: number;
  /** One shortage/excess figure per date, shift, and machine. Null when no counter is saved. */
  shiftShortageExcess: number | null;
  hasSufficientData: boolean;
};

export function calculateKPIs(
  records: ProductionRecord[],
  _downtimeEvents: DowntimeEvent[],
  completeRecords: ProductionRecord[] = records,
): CalculatedKPIs {
  const totalProduction = records.reduce((sum, r) => sum + finiteOrZero(r.actual), 0);
  const productionTarget = records.reduce((sum, r) => sum + finiteOrZero(r.target), 0);
  const ratedRecords = records.filter((r) => typeof r.goodShots === "number" && Number.isFinite(r.goodShots));
  const goodShots = ratedRecords.reduce((sum, r) => sum + r.goodShots, 0);
  const qualityBase = ratedRecords.reduce((sum, r) => sum + finiteOrZero(r.actual), 0);
  const offShots = records.reduce((sum, r) => sum + finiteOrZero(r.offShots), 0);
  let operatorRejections = 0;
  let qaRejections = 0;
  let totalRejections = 0;
  records.forEach((r) => {
    totalRejections += rejectionCount(r);
    if (typeof r.rejectedShots !== "number") {
      operatorRejections += finiteOrZero(r.operatorRejections);
      qaRejections += finiteOrZero(r.qaRejections);
    }
  });
  const estimatedDowntimeMinutes = roundProductionNumber(
    records.reduce((sum, r) => sum + finiteOrZero(r.estimatedDowntimeMinutes), 0),
  );
  const shiftShortageExcess = summedShiftShortage(records, completeRecords);

  const achievementPct = productionTarget > 0 ? (totalProduction / productionTarget) * 100 : 0;
  const rejectionRate = rejectionPercent(totalRejections, totalProduction) ?? 0;

  // The prototype has no approved planned-time definition, measured operating time,
  // or verified ideal-cycle-time data. Stoppage sample events are not production metrics.
  const plannedProductionMinutes: number | null = null;
  const operatingMinutes: number | null = null;
  const availability = 0;
  const performance = 0;
  const quality = qualityBase > 0 ? Math.max(0, Math.min(1.0, goodShots / qualityBase)) : 0;

  const hasSufficientData = false;
  const oeePct = 0;

  return {
    totalProduction,
    productionTarget,
    achievementPct: Number(achievementPct.toFixed(1)),
    plannedProductionMinutes,
    operatingMinutes,
    totalDowntimeMinutes: 0,
    availabilityPct: Number((availability * 100).toFixed(1)),
    performancePct: Number((performance * 100).toFixed(1)),
    qualityPct: Number((quality * 100).toFixed(1)),
    oeePct,
    totalRejections,
    goodShots,
    offShots,
    operatorRejections,
    qaRejections,
    rejectionRate,
    estimatedDowntimeMinutes,
    shiftShortageExcess,
    hasSufficientData,
  };
}

export type MachineCalculatedMetrics = {
  machine: MachineSummary;
  recordsCount: number;
  target: number;
  actual: number;
  goodShots: number;
  offShots: number;
  rejections: number;
  operatorRejections: number;
  qaRejections: number;
  achievementPct: number;
  rejectionRate: number;
  plannedMinutes: number | null;
  operatingMinutes: number | null;
  /** Reserved for measured downtime; sample stoppage events are excluded. */
  downtimeMinutes: number;
  /** Sum of saved estimates on this machine's records. Excluded from OEE. */
  estimatedDowntimeMinutes: number;
  availabilityPct: number;
  performancePct: number;
  /** Shot yield for records that stored an Actual/OK figure. This is not OEE quality. */
  qualityPct: number;
  /** OEE quality from the 120T workbook inputs. Null until those inputs are saved. */
  oeeQualityPct: number | null;
  oeePct: number;
  hasData: boolean;
};

export function calculateMachineMetrics(
  machine: MachineSummary,
  records: ProductionRecord[],
  _downtimeEvents: DowntimeEvent[],
  oeeInputs?: OeeInputFields | null,
): MachineCalculatedMetrics {
  const machineRecords = records.filter((r) => r.machineId === machine.id);

  const target = machineRecords.reduce((sum, r) => sum + finiteOrZero(r.target), 0);
  const actual = machineRecords.reduce((sum, r) => sum + finiteOrZero(r.actual), 0);
  const ratedRecords = machineRecords.filter((r) => typeof r.goodShots === "number" && Number.isFinite(r.goodShots));
  const goodShots = ratedRecords.reduce((sum, r) => sum + r.goodShots, 0);
  const qualityBase = ratedRecords.reduce((sum, r) => sum + finiteOrZero(r.actual), 0);
  const offShots = machineRecords.reduce((sum, r) => sum + finiteOrZero(r.offShots), 0);
  let operatorRejections = 0;
  let qaRejections = 0;
  let rejections = 0;
  machineRecords.forEach((r) => {
    rejections += rejectionCount(r);
    if (typeof r.rejectedShots !== "number") {
      operatorRejections += finiteOrZero(r.operatorRejections);
      qaRejections += finiteOrZero(r.qaRejections);
    }
  });
  const downtimeMinutes = 0;
  const estimatedDowntimeMinutes = roundProductionNumber(
    machineRecords.reduce((sum, r) => sum + finiteOrZero(r.estimatedDowntimeMinutes), 0),
  );

  const achievementPct = target > 0 ? Number(((actual / target) * 100).toFixed(1)) : 0;
  const rejectionRate = rejectionPercent(rejections, actual) ?? 0;

  const quality = qualityBase > 0 ? Math.max(0, Math.min(1.0, goodShots / qualityBase)) : 0;
  const workbook = machine.id === OEE_MACHINE_ID && oeeInputs ? calculateWorkbookOee(oeeInputs) : null;
  const hasData = workbook?.oee != null;

  return {
    machine,
    recordsCount: machineRecords.length,
    target,
    actual,
    goodShots,
    offShots,
    rejections,
    operatorRejections,
    qaRejections,
    achievementPct,
    rejectionRate,
    plannedMinutes: hasData ? oeeInputs?.availableMinutes ?? null : null,
    operatingMinutes: hasData ? workbook?.minutesWorked ?? null : null,
    downtimeMinutes,
    estimatedDowntimeMinutes,
    availabilityPct: hasData && workbook?.utilisation != null ? Number((workbook.utilisation * 100).toFixed(2)) : 0,
    performancePct: hasData && workbook?.performance != null ? Number((workbook.performance * 100).toFixed(2)) : 0,
    qualityPct: Number((quality * 100).toFixed(1)),
    oeeQualityPct: hasData && workbook?.quality != null ? Number((workbook.quality * 100).toFixed(2)) : null,
    oeePct: hasData && workbook?.oee != null ? Number((workbook.oee * 100).toFixed(2)) : 0,
    hasData,
  };
}

export function machineIdFromName(machine: string): string {
  return machine.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function normalizedHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Excel clock text such as 08:01/09, or a plain number of hours. */
export function parseHoursEntry(raw: string): { value: number; entry: string; error?: string } {
  const text = raw.trim();
  if (!text) return { value: 0, entry: "", error: "Hours is required." };
  if (/^\d+(\.\d+)?$/.test(text)) {
    const value = Number(text);
    if (value < 0) return { value, entry: "", error: "Hours cannot be negative." };
    return { value, entry: "" };
  }
  const match = text.match(/^(\d{2})[:;](\d{2})\/(\d{2})$/);
  if (!match) return { value: 0, entry: "", error: "Hours must be a number or an Excel range such as 08:01/09." };
  const startMinute = Number(match[2]);
  const startHour = Number(match[1]);
  const endHour = Number(match[3]);
  if (startMinute > 59 || endHour <= startHour) {
    return { value: 0, entry: "", error: "Hours range could not be read. Use a number or 08:01/09." };
  }
  return { value: endHour - startHour, entry: `${match[1]}:${match[2]}/${match[3]}` };
}

function plainClockLabel(value: string): string | null {
  const match = /^(\d{1,2})[:;](\d{2})$/.exec(value.trim());
  const hours = match?.[1];
  const minutes = match?.[2];
  if (!hours || !minutes || clockMinutes(value) == null) return null;
  return `${hours.padStart(2, "0")}:${minutes}`;
}

/**
 * Hour label for charts only. A stored time slot wins. Otherwise the Excel
 * hours range is read with the same parser used on import. A missing or
 * invalid range returns null so the chart does not invent a slot.
 * This does not write `time` or `hoursEntry`.
 */
export function chartHourLabel(record: { time?: string; hoursEntry?: string }): string | null {
  const fromTime = plainClockLabel(record.time ?? "");
  if (fromTime) return fromTime;
  const parsed = parseHoursEntry(record.hoursEntry ?? "");
  return parsed.entry || null;
}

export type ChartHourBucket<T> = {
  time: string;
  order: number;
  records: T[];
};

/**
 * One chart bar per readable hour. Shift B hours before 08:00 stay after
 * midnight through plantSlotOrder. The same clock on both shifts stays two
 * bars. Records with no readable slot are left out.
 */
export function groupRecordsByChartHour<T extends { time: string; shift?: string; hoursEntry?: string }>(
  records: readonly T[],
): ChartHourBucket<T>[] {
  const groups = new Map<string, { label: string; order: number; shift: string; records: T[] }>();
  for (const record of records) {
    const label = chartHourLabel(record);
    if (label == null) continue;
    const order = plantSlotOrder(record.time, record.shift ?? "", record.hoursEntry ?? "");
    const key = `${order}|${label}`;
    const existing = groups.get(key);
    if (existing) existing.records.push(record);
    else groups.set(key, { label, order, shift: record.shift ?? "", records: [record] });
  }
  const buckets = Array.from(groups.values()).sort((a, b) => a.order - b.order || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  const labelCount = new Map<string, number>();
  for (const bucket of buckets) labelCount.set(bucket.label, (labelCount.get(bucket.label) ?? 0) + 1);
  return buckets.map((bucket) => {
    const shift = normalizeShift(bucket.shift);
    const shared = (labelCount.get(bucket.label) ?? 0) > 1 && (shift === "Shift A" || shift === "Shift B");
    return {
      time: shared ? `${bucket.label} ${shift}` : bucket.label,
      order: bucket.order,
      records: bucket.records,
    };
  });
}

/** Keeps short demo slots horizontal. Angles Excel ranges so each hour stays readable. */
export function chartHourAxisProps(rows: readonly { time: string }[]): {
  tick: { fontSize: number };
  interval?: 0;
  angle?: number;
  textAnchor?: "end";
  height?: number;
} {
  if (!rows.some((row) => row.time.includes("/"))) return { tick: { fontSize: 11 } };
  return { tick: { fontSize: 10 }, interval: 0, angle: -40, textAnchor: "end", height: 64 };
}

const headerAliases: Record<ImportField, string[]> = {
  date: ["date", "productiondate", "workdate", "timestamp"],
  shift: ["shift", "shifttype"],
  machine: ["machine", "machinename", "machineno", "machineid", "press"],
  operator: ["operator", "operators", "operatorname", "empname"],
  part: ["part", "partname", "product", "item"],
  target: ["target", "planned", "plantarget", "targetquantity", "targetshots"],
  actual: ["prodshot", "prodshots", "productionshot", "productionshots", "onokshots", "onokshot"],
  goodShots: ["okshot", "okshots", "goodshots", "goodproduction", "good", "goodquantity", "actualok", "actualokshots"],
  offShots: ["offshots", "offshot", "offs", "offquantity"],
  operatorRejections: ["operatorrejection", "operatorrejections", "operatorreject", "oprejection"],
  qaRejections: ["qarejection", "qarejections", "qareject", "qualityrejection"],
};

/** Row-level production shots. "ON OK SHOTS" is this column on 150T, 180T, 420T-I and 800T. */
const PRODUCTION_FALLBACK_ALIASES = ["actual", "production", "actualquantity", "totalproduction"];
/** Row-level Actual/OK. Used only after a dedicated production column has been claimed. */
const OK_FALLBACK_ALIASES = ["actual"];

/** Known press tabs. Other names are skipped unless the sheet itself has production columns. */
export const IMPORT_MACHINE_SHEETS = [
  { name: "120T", id: "120t" },
  { name: "150T", id: "150t" },
  { name: "180T", id: "180t" },
  { name: "420T-I", id: "420t-i" },
  { name: "420T-II", id: "420t-ii" },
  { name: "800T", id: "800t" },
] as const;

const machineSheetAliases: Record<string, { name: string; id: string }> = {
  "120t": { name: "120T", id: "120t" },
  "150t": { name: "150T", id: "150t" },
  "180t": { name: "180T", id: "180t" },
  "420ti": { name: "420T-I", id: "420t-i" },
  "420t1": { name: "420T-I", id: "420t-i" },
  "420i": { name: "420T-I", id: "420t-i" },
  "420tii": { name: "420T-II", id: "420t-ii" },
  "420t2": { name: "420T-II", id: "420t-ii" },
  "420ii": { name: "420T-II", id: "420t-ii" },
  "800t": { name: "800T", id: "800t" },
};

export function matchImportMachineSheet(sheetName: string): { name: string; id: string } | null {
  return machineSheetAliases[normalizedHeader(sheetName)] ?? null;
}

type ExtraImportKind = "number" | "text" | "boolean" | "reasons" | "hours" | "plungerStatus";

const EXTRA_IMPORT_FIELDS: { key: keyof ProductionRecord; aliases: string[]; kind: ExtraImportKind }[] = [
  { key: "time", aliases: ["time", "timeslot", "hourslot"], kind: "text" },
  { key: "shiftSupervisor", aliases: ["shiftsupervisor", "shiftsupervisors", "shiftsupervisiors", "supervisor"], kind: "text" },
  { key: "hours", aliases: ["hours", "plannedhours"], kind: "hours" },
  { key: "itemCode", aliases: ["itemcode", "partcode"], kind: "text" },
  { key: "machineCounterShots", aliases: ["machinecounter", "machinecountershots", "countershots", "totalshotsaspercountermachine"], kind: "number" },
  { key: "idleReason", aliases: ["idlereason", "reasonforidle", "reason", "idelcode", "idlecode"], kind: "text" },
  { key: "heatNumber", aliases: ["heatnumber", "heatno"], kind: "text" },
  { key: "ingotAlloy", aliases: ["ingot", "ingotused", "ingotusedalloy", "alloy"], kind: "text" },
  { key: "dieCoatLitres", aliases: ["diecoat", "diecoatlitres", "diecoatinltrs"], kind: "number" },
  { key: "shotBeadsKg", aliases: ["shotbeads", "shotbeadskg", "shotbeadsinkgs"], kind: "number" },
  { key: "plungerSize", aliases: ["plungersize"], kind: "text" },
  { key: "plungerChanged", aliases: ["plungerchangedandlifestatus", "plungerchangedstatus", "plungerchanged", "plungerstatus"], kind: "plungerStatus" },
  { key: "plungerOpeningBalance", aliases: ["plungeropening", "plungeropeningbalance", "openingbalance"], kind: "number" },
  { key: "startupOnShot", aliases: ["startuponshot"], kind: "number" },
  { key: "blowHoleCheck", aliases: ["blowholecheck"], kind: "number" },
  { key: "proofMachining", aliases: ["proofmachining", "prrofmachining"], kind: "number" },
  { key: "concentricityCheck", aliases: ["concentricitycheck", "concentricity"], kind: "number" },
  { key: "reworkQuantity", aliases: ["reworkquantity", "reworkqty"], kind: "number" },
  { key: "reworkReason", aliases: ["reworkreason"], kind: "text" },
  { key: "ncQuantity", aliases: ["ncquantity", "ncqty", "nc", "noofnc"], kind: "number" },
  { key: "rejectedShots", aliases: ["rejshot", "rejshots", "rejectedshots"], kind: "number" },
  { key: "cavity", aliases: ["cavity"], kind: "number" },
  { key: "shotWeight", aliases: ["shotweight"], kind: "number" },
  { key: "castingWeight", aliases: ["castingweight"], kind: "number" },
  { key: "hourlyTarget", aliases: ["hourlytarget"], kind: "number" },
  { key: "estimatedDowntimeMinutes", aliases: ["estimateddowntime", "estimateddowntimeminutes"], kind: "number" },
  { key: "rejectionEntries", aliases: ["rejectionreasons", "reasonrejections", "reasons"], kind: "reasons" },
];

/** October workbook tabs that are not hourly production logs. */
const UNRELATED_SHEET_NAMES = new Set([
  "operatorperformance",
  "masterlistofdevelopeditems",
  "alphavalues",
  "chart2",
  "idealcode",
  "rejectioncode",
  "itemcode",
  "dienamelist",
  "diewisebreakdowns",
]);

function headerMatches(header: string, aliases: string[]): boolean {
  return header !== "" && aliases.includes(header);
}

export function inferImportMapping(headers: string[]): ImportMapping {
  const normalized = headers.map(normalizedHeader);
  const taken = new Set<number>();
  const take = (aliases: string[]): number | null => {
    const index = normalized.findIndex((header, column) => !taken.has(column) && headerMatches(header, aliases));
    if (index >= 0) taken.add(index);
    return index >= 0 ? index : null;
  };
  const mapping = {} as ImportMapping;
  for (const field of IMPORT_FIELDS) {
    if (field.key === "actual" || field.key === "goodShots") continue;
    mapping[field.key] = take(headerAliases[field.key]);
  }
  mapping.actual = take(headerAliases.actual) ?? take(PRODUCTION_FALLBACK_ALIASES);
  mapping.goodShots = take(headerAliases.goodShots) ?? take(OK_FALLBACK_ALIASES);
  return mapping;
}

/** Machine-sheet defect column. Operator and quality codes are not column headers. */
export function reasonCodeForSheetHeader(machineId: string, header: string): string | null {
  const key = normalizedHeader(header);
  if (!key) return null;
  const reasons = rejectionReasonsForMachine(machineId).filter(
    (reason) => !reason.code.startsWith("OP-") && !reason.code.startsWith("QA-"),
  );
  return reasons.find((reason) => normalizedHeader(reason.label) === key)?.code ?? null;
}

function sacrificeField(header: string): "startupOnShot" | "blowHoleCheck" | "proofMachining" | "concentricityCheck" | null {
  const key = normalizedHeader(header);
  if (!key) return null;
  if (key.startsWith("startuponshot")) return "startupOnShot";
  if (key.startsWith("blowholecheck")) return "blowHoleCheck";
  if (key.startsWith("proofmachining") || key.startsWith("prrofmachining")) return "proofMachining";
  if (key.startsWith("concentricity") || key === "cc") return "concentricityCheck";
  return null;
}

function isSacrificeSubheader(row: unknown[]): boolean {
  return row.some((cell) => sacrificeField(String(cell ?? "")) != null);
}

export type ParsedSheet = {
  sheetName: string;
  recognized: boolean;
  machineName: string | null;
  headerRowIndex: number;
  headers: string[];
  rows: unknown[][];
  skippedReason?: string;
};

export type ParsedWorkbook = {
  sheets: ParsedSheet[];
  skippedSheetNames: string[];
};

/** Header row in the first 25 rows with at least two known production columns. */
export function findHeaderRow(grid: unknown[][]): number {
  let best = -1;
  let bestScore = 0;
  const limit = Math.min(grid.length, 25);
  for (let index = 0; index < limit; index += 1) {
    const headers = (grid[index] ?? []).map((cell) => String(cell ?? "").trim());
    if (headers.filter(Boolean).length < 2) continue;
    const mapping = inferImportMapping(headers);
    const score = IMPORT_FIELDS.filter((field) => mapping[field.key] != null).length;
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  }
  return bestScore >= 2 ? best : -1;
}

export async function parseWorkbook(buffer: ArrayBuffer): Promise<ParsedWorkbook> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  if (workbook.SheetNames.length === 0) throw new Error("This workbook has no worksheets.");
  const sheets: ParsedSheet[] = [];
  const skippedSheetNames: string[] = [];
  workbook.SheetNames.forEach((sheetName) => {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) return;
    if (UNRELATED_SHEET_NAMES.has(normalizedHeader(sheetName))) {
      skippedSheetNames.push(sheetName);
      sheets.push({
        sheetName,
        recognized: false,
        machineName: null,
        headerRowIndex: -1,
        headers: [],
        rows: [],
        skippedReason: "Sheet is not a machine production log.",
      });
      return;
    }
    const grid = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: "",
      blankrows: true,
      raw: false,
    });
    const machine = matchImportMachineSheet(sheetName);
    const headerRowIndex = findHeaderRow(grid);
    if (headerRowIndex < 0) {
      skippedSheetNames.push(sheetName);
      sheets.push({
        sheetName,
        recognized: false,
        machineName: machine?.name ?? null,
        headerRowIndex: -1,
        headers: [],
        rows: [],
        skippedReason: "No production header found.",
      });
      return;
    }
    let headers = (grid[headerRowIndex] ?? []).map((cell) => String(cell ?? "").trim());
    const dataRows = grid.slice(headerRowIndex + 1);
    const subheader = dataRows[0];
    if (subheader && isSacrificeSubheader(subheader)) {
      headers = headers.map((header, index) => {
        const nested = String(subheader[index] ?? "").trim();
        return nested || header;
      });
    }
    const mapping = inferImportMapping(headers);
    const hasCore = mapping.date != null && (mapping.actual != null || mapping.target != null);
    if (!machine && !hasCore) {
      skippedSheetNames.push(sheetName);
      sheets.push({
        sheetName,
        recognized: false,
        machineName: null,
        headerRowIndex,
        headers,
        rows: [],
        skippedReason: "Sheet is not a machine sheet and has no production columns.",
      });
      return;
    }
    sheets.push({
      sheetName,
      recognized: true,
      machineName: machine?.name ?? null,
      headerRowIndex,
      headers,
      rows: dataRows,
    });
  });
  return { sheets, skippedSheetNames };
}

function valueAt(row: unknown[], mapping: ImportMapping, field: ImportField): string {
  const index = mapping[field];
  if (index === null) return "";
  return String(row[index] ?? "").trim();
}

/** Blank cells stay blank. A real zero is returned as 0. Invalid text returns null. */
function numericValue(value: string): number | null | "blank" {
  const text = value.replaceAll(",", "").trim().replace(/\.$/, "");
  if (!text) return "blank";
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** October dates are m/d/yy. Trial notes such as 03-10-2026(TRIAL) stay as written. */
function normalizeImportedDate(value: string): string {
  const text = value.trim();
  if (!text) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const serial = /^\d{5,6}(?:\.0+)?$/.exec(text);
  if (serial) {
    const valueNumber = Number(text);
    if (valueNumber > 20000 && valueNumber < 80000) return excelSerialToIso(valueNumber);
  }
  const md = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text);
  if (!md) return text;
  const month = Number(md[1]);
  const day = Number(md[2]);
  let year = Number(md[3]);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return text;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function excelSerialToIso(serial: number): string {
  const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000);
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utc.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseReasonCell(value: string): RejectionEntry[] | null {
  const parts = value.split(/[;|]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return [];
  const entries: RejectionEntry[] = [];
  for (const part of parts) {
    const match = /^([A-Za-z0-9_ -]+)\s*[:=x×]\s*(\d+(?:\.\d+)?)$/.exec(part);
    const code = match?.[1]?.trim();
    const quantity = match?.[2];
    if (!code || quantity == null) return null;
    entries.push({
      reasonCode: code.toUpperCase().replace(/\s+/g, "_"),
      quantity: Number(quantity),
    });
  }
  return entries;
}

export type ImportValidationOptions = {
  defaultMachine?: string;
  sheetName?: string;
  /** 1-based worksheet row of the header. */
  headerRowNumber?: number;
  /** Header labels, used to read optional columns that are not in the core mapping. */
  headers?: string[];
};

function extraColumnIndexes(
  headers: string[],
  mapping: ImportMapping,
): { key: keyof ProductionRecord; index: number; kind: ExtraImportKind }[] {
  const taken = new Set(Object.values(mapping).filter((index): index is number => index != null));
  const normalized = headers.map(normalizedHeader);
  const columns: { key: keyof ProductionRecord; index: number; kind: ExtraImportKind }[] = [];
  EXTRA_IMPORT_FIELDS.forEach((field) => {
    const index = normalized.findIndex((header, column) => !taken.has(column) && field.aliases.includes(header));
    if (index >= 0) {
      taken.add(index);
      columns.push({ key: field.key, index, kind: field.kind });
    }
  });
  normalized.forEach((header, index) => {
    if (taken.has(index) || columns.some((column) => column.index === index)) return;
    const field = sacrificeField(header);
    if (!field || columns.some((column) => column.key === field)) return;
    taken.add(index);
    columns.push({ key: field, index, kind: "number" });
  });
  return columns;
}

export function validateImportedRows(
  rows: unknown[][],
  mapping: ImportMapping,
  options?: ImportValidationOptions,
): {
  valid: ProductionRecord[];
  issues: ImportIssue[];
  requiredMappingMissing: string[];
} {
  const requiredFields = IMPORT_FIELDS.filter(
    (field) => field.required && !(field.key === "machine" && options?.defaultMachine),
  );
  const requiredMappingMissing = requiredFields
    .filter((field) => mapping[field.key] === null)
    .map((field) => field.label);
  if (requiredMappingMissing.length > 0) return { valid: [], issues: [], requiredMappingMissing };

  const valid: ProductionRecord[] = [];
  const issues: ImportIssue[] = [];
  const headerRowNumber = options?.headerRowNumber ?? 1;
  const sheetSlug = (options?.sheetName ?? "sheet").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "sheet";
  const extraColumns = extraColumnIndexes(options?.headers ?? [], mapping);
  const usedColumns = new Set<number>([
    ...Object.values(mapping).filter((index): index is number => index != null),
    ...extraColumns.map((column) => column.index),
  ]);
  const machineKey = machineIdFromName(options?.defaultMachine || options?.sheetName || "");
  const reasonColumns = (options?.headers ?? []).flatMap((header, index) => {
    if (usedColumns.has(index)) return [];
    const code = reasonCodeForSheetHeader(machineKey, header);
    if (!code) return [];
    return [{ index, code, header }];
  });
  rows.forEach((row, index) => {
    if (!row.some((cell) => String(cell ?? "").trim() !== "")) return;
    const errors: string[] = [];
    const date = normalizeImportedDate(valueAt(row, mapping, "date"));
    const shift = normalizeShift(valueAt(row, mapping, "shift"));
    const machineCell = valueAt(row, mapping, "machine");
    const operator = valueAt(row, mapping, "operator");
    const partCell = valueAt(row, mapping, "part");
    const itemIndex = extraColumns.find((column) => column.key === "itemCode")?.index;
    const itemText = itemIndex == null ? "" : String(row[itemIndex] ?? "").trim();
    if (!date && !shift && !machineCell && !operator && !partCell && !itemText) return;
    const machine = machineCell || options?.defaultMachine || "";
    const targetCell = numericValue(valueAt(row, mapping, "target"));
    const actualCell = numericValue(valueAt(row, mapping, "actual"));
    const optionalNumber = (field: ImportField, label: string): number | undefined => {
      if (mapping[field] === null) return undefined;
      const value = numericValue(valueAt(row, mapping, field));
      if (value === "blank") return undefined;
      if (value === null) {
        errors.push(`${label} must be a non-negative number.`);
        return undefined;
      }
      return value;
    };
    if (!date) errors.push("Production date is missing.");
    if (!shift) errors.push("Shift is missing.");
    if (!machine) errors.push("Machine is missing.");
    if (targetCell === "blank") errors.push("Target is missing.");
    else if (targetCell === null) errors.push("Target must be a non-negative number.");
    if (actualCell === "blank") errors.push("Production shots are missing.");
    else if (actualCell === null) errors.push("Production shots must be a non-negative number.");
    const goodShots = optionalNumber("goodShots", "Actual/OK shots");
    const offShots = optionalNumber("offShots", "Off shots");
    const operatorRejections = optionalNumber("operatorRejections", "Operator rejection");
    const qaRejections = optionalNumber("qaRejections", "QA rejection");
    const targetValue = typeof targetCell === "number" ? targetCell : null;
    const actualValue = typeof actualCell === "number" ? actualCell : null;
    if (actualValue !== null && goodShots != null && goodShots > actualValue) {
      errors.push("Actual/OK shots cannot exceed production shots.");
    }

    const extras: Partial<ProductionRecord> = {};
    extraColumns.forEach((column) => {
      const raw = String(row[column.index] ?? "").trim();
      if (!raw || raw.startsWith("#")) return;
      if (column.kind === "hours") {
        const parsed = parseHoursEntry(raw);
        if (parsed.error) {
          errors.push(parsed.error);
          return;
        }
        extras.hours = parsed.value;
        if (parsed.entry) extras.hoursEntry = parsed.entry;
        return;
      }
      if (column.kind === "plungerStatus") {
        const historicalLife = numericValue(raw);
        if (typeof historicalLife === "number") {
          extras.historicalPlungerLife = historicalLife;
          return;
        }
        const token = raw.toLowerCase();
        if (["yes", "y", "true", "changed"].includes(token)) extras.plungerChanged = true;
        else if (["no", "n", "false", "unchanged", "not changed"].includes(token)) extras.plungerChanged = false;
        else errors.push("Plunger changed must be Changed or Not changed.");
        return;
      }
      if (column.kind === "number") {
        const allowNegative = column.key === "estimatedDowntimeMinutes";
        const text = raw.replaceAll(",", "").trim().replace(/\.$/, "");
        const parsed = Number(text);
        const value = !text
          ? "blank"
          : Number.isFinite(parsed) && (allowNegative || parsed >= 0)
            ? parsed
            : null;
        if (value === "blank") return;
        if (value === null) {
          errors.push(allowNegative
            ? "Estimated downtime must be a finite number."
            : `${String(column.key)} must be a non-negative number.`);
          return;
        }
        (extras as Record<string, unknown>)[column.key] = value;
        return;
      }
      if (column.kind === "boolean") {
        const token = raw.toLowerCase();
        if (["yes", "y", "true", "changed", "1"].includes(token)) extras.plungerChanged = true;
        else if (["no", "n", "false", "unchanged", "0"].includes(token)) extras.plungerChanged = false;
        else errors.push("Plunger changed must be Changed or Not changed.");
        return;
      }
      if (column.kind === "reasons") {
        const entries = parseReasonCell(raw);
        if (!entries) {
          errors.push("Rejection reasons could not be read. Use CODE:quantity, separated by semicolons.");
          return;
        }
        extras.rejectionEntries = entries;
        extras.reasonRejectionTotal = roundProductionNumber(entries.reduce((sum, entry) => sum + entry.quantity, 0));
        return;
      }
      if (column.key === "idleReason") {
        const label = idleReasonForCode(raw);
        if (label) {
          extras.idleCode = raw;
          extras.idleReason = label;
        } else {
          extras.idleReason = raw;
        }
        return;
      }
      (extras as Record<string, unknown>)[column.key] = raw;
    });
    const columnReasons: RejectionEntry[] = [];
    reasonColumns.forEach((column) => {
      const raw = String(row[column.index] ?? "").trim();
      if (!raw || raw.startsWith("#")) return;
      const value = numericValue(raw);
      if (value === "blank") return;
      if (value === null) {
        errors.push(`${column.header} must be a non-negative number.`);
        return;
      }
      if (value === 0 || columnReasons.some((entry) => entry.reasonCode === column.code)) return;
      columnReasons.push({ reasonCode: column.code, quantity: value });
    });
    if (columnReasons.length > 0) {
      const merged = [...(extras.rejectionEntries ?? [])];
      columnReasons.forEach((entry) => {
        if (!merged.some((existing) => existing.reasonCode === entry.reasonCode)) merged.push(entry);
      });
      extras.rejectionEntries = merged;
      extras.reasonRejectionTotal = roundProductionNumber(merged.reduce((sum, entry) => sum + entry.quantity, 0));
    }

    if (errors.length > 0 || targetValue === null || actualValue === null) {
      issues.push({ row: headerRowNumber + index + 1, errors });
      return;
    }
    const itemCell = typeof extras.itemCode === "string" ? extras.itemCode : partCell;
    const matched = itemCell ? matchItem(itemCell) : null;
    const record = {
      id: `workbook-${sheetSlug}-${headerRowNumber + index + 1}`,
      date,
      machineId: machineIdFromName(machine),
      machine,
      operator,
      part: matched ? partLabel(matched) : partCell,
      shift,
      target: targetValue,
      actual: actualValue,
      productionShots: actualValue,
      source: "imported" as const,
      ...(goodShots != null ? { goodShots, actualShots: goodShots } : {}),
      ...(offShots != null ? { offShots } : {}),
      ...(operatorRejections != null ? { operatorRejections } : {}),
      ...(qaRejections != null ? { qaRejections } : {}),
      ...extras,
      time: typeof extras.time === "string" ? extras.time : "",
      ...(matched ? { itemCode: matched.itemCode, partName: matched.partName } : {}),
    } as ProductionRecord;

    const sacrifice = [record.startupOnShot, record.blowHoleCheck, record.proofMachining, record.concentricityCheck]
      .filter((value): value is number => typeof value === "number");
    if (sacrifice.length > 0) {
      record.totalSacrifice = roundProductionNumber(sacrifice.reduce((sum, value) => sum + value, 0));
    }
    if (typeof record.reworkQuantity === "number") {
      record.totalNC = roundProductionNumber(finiteOrZero(record.reworkQuantity));
    }
    if (goodShots != null && typeof record.totalNC === "number") {
      record.actualPlusNC = roundProductionNumber(goodShots + record.totalNC);
    }
    if (typeof record.cavity === "number") {
      record.quantity = roundProductionNumber(actualValue * record.cavity);
      if (typeof record.rejectedShots === "number") {
        record.rejectedQuantity = roundProductionNumber(record.rejectedShots * record.cavity);
      }
    }
    if (typeof record.shotWeight === "number" && offShots != null) {
      const dieShots = roundProductionNumber(actualValue + offShots);
      record.totalShotsAsPerDie = dieShots;
      record.totalShotWeight = roundProductionNumber(dieShots * record.shotWeight);
    }
    if (record.estimatedDowntimeMinutes == null) {
      const estimate = estimateDowntimeMinutes({
        hours: record.hours ?? null,
        target: targetValue,
        productionShots: actualValue,
        offShots: offShots ?? 0,
      });
      if (estimate != null) record.estimatedDowntimeMinutes = estimate;
    }
    if (record.idleCode && !record.idleReason) {
      const label = idleReasonForCode(record.idleCode);
      if (label) record.idleReason = label;
    }
    valid.push(record);
  });
  return { valid, issues, requiredMappingMissing };
}

export function productionRecordExportRows(records: ProductionRecord[]): Record<string, string | number>[] {
  const balances = new Map(shiftShotBalances(records).map((row) => [shiftGroupKey(row), row.shortageExcess]));
  const itemTotals = new Map(shiftItemTotals(records).map((row) => [shiftItemGroupKey(row), row]));
  const life = plungerLifeByRecordId(records);
  return records.map((record) => {
    const group = itemTotals.get(shiftItemGroupKey(record));
    return {
    Date: record.date,
    "Time slot": record.time,
    Machine: record.machine,
    Shift: record.shift,
    "Shift supervisor": record.shiftSupervisor ?? "",
    Operator: record.operator,
    "Item code": record.itemCode ?? "",
    "Part name": record.partName ?? "",
    "Part label": record.part,
    "Shot weight": record.shotWeight ?? "",
    "Casting weight": record.castingWeight ?? "",
    Cavity: record.cavity ?? "",
    "Hourly target (shots)": record.hourlyTarget ?? "",
    "Planned hours": record.hours ?? "",
    "Target (shots)": record.target,
    "Target overridden": record.targetOverridden ? "Yes" : "",
    "Production shots": record.productionShots ?? record.actual,
    "Actual/OK shots": record.actualShots ?? (typeof record.goodShots === "number" ? record.goodShots : ""),
    "Off shots": typeof record.offShots === "number" ? record.offShots : "",
    "Machine counter shots": record.machineCounterShots ?? "",
    "Shift shortage/excess (shift total, repeated on each hour)": balances.get(shiftGroupKey(record)) ?? "",
    "Rejected shots": record.rejectedShots ?? "",
    "Quantity (parts)": record.quantity ?? "",
    "Rejected quantity (parts)": record.rejectedQuantity ?? "",
    "Total shots as per die": record.totalShotsAsPerDie ?? "",
    "Total shot weight": record.totalShotWeight ?? "",
    "Reason rows": (record.rejectionEntries ?? [])
      .map((entry) => `${entry.reasonCode} ${rejectionReasonLabel(entry.reasonCode)}:${entry.quantity}`)
      .join("; "),
    "Rejection comment": record.rejectionComment ?? "",
    "Reason total (shots)": record.reasonRejectionTotal ?? "",
    "Startup on shot": record.startupOnShot ?? "",
    "Blow hole check": record.blowHoleCheck ?? "",
    "Proof machining": record.proofMachining ?? "",
    "Concentricity check": record.concentricityCheck ?? "",
    "Total sacrifice (shots)": record.totalSacrifice ?? "",
    "Rework quantity (shots)": record.reworkQuantity ?? "",
    "Rework reason": record.reworkReason ?? "",
    "NC quantity (shots)": record.ncQuantity ?? "",
    "Total production (date, machine, shift, item)": group?.totalProduction ?? "",
    "Total actual (date, machine, shift, item)": group?.totalActual ?? "",
    "Total rejections (date, machine, shift, item)": group?.totalRejections ?? "",
    "Rejection % (date, machine, shift, item)": group?.rejectionPct ?? "",
    "Total off shots (date, machine, shift, item)": group?.totalOffShots ?? "",
    "Total NC (shots)": group?.totalNC ?? "",
    "Actual + NC (shots)": group?.actualPlusNC ?? "",
    "Idle code": record.idleCode ?? "",
    "Idle reason": record.idleReason ?? "",
    "Estimated downtime (min)": record.estimatedDowntimeMinutes ?? "",
    "Ingot alloy": record.ingotAlloy ?? "",
    "Heat number": record.heatNumber ?? "",
    "Die coat (L)": record.dieCoatLitres ?? "",
    "Shot beads (kg)": record.shotBeadsKg ?? "",
    "Plunger size": record.plungerSize ?? "",
    "Plunger changed": record.plungerChanged == null ? "" : record.plungerChanged ? "Changed" : "Not changed",
    "Plunger opening balance": record.plungerOpeningBalance ?? "",
    "Plunger life (shots)": life.get(record.id) ?? "",
    "Historical plunger life": record.historicalPlungerLife ?? "",
    "Operator rejections (legacy shots)": typeof record.operatorRejections === "number" ? record.operatorRejections : "",
    "QA rejections (legacy shots)": typeof record.qaRejections === "number" ? record.qaRejections : "",
    "Achievement %": record.target > 0 ? `${((record.actual / record.target) * 100).toFixed(1)}%` : "",
    Source: record.source,
  };
  });
}

export function downloadCsv(rows: Record<string, string | number>[], filename: string): void {
  if (rows.length === 0) return;
  const columns = Object.keys(rows[0] ?? {});
  const escapeCell = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  const content = [columns, ...rows.map((row) => columns.map((column) => String(row[column] ?? "")))]
    .map((line) => line.map((cell) => escapeCell(cell)).join(","))
    .join("\r\n");
  const blob = new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

type ClientBlockCells = Partial<{
  totalProduction: number;
  totalActual: number;
  shortageExcess: number;
  totalRejections: number;
  rejectionPct: number;
  totalOffShots: number;
  totalNC: number;
  actualPlusNC: number;
}>;

type ClientColumn = {
  header: string;
  subheader?: string;
  field?: keyof ProductionRecord | "shiftLabel" | "hoursText" | "production" | "actualShots" | "partLabel" | "plungerLife";
  reasonCode?: string;
  total?: keyof ClientBlockCells;
};

function clientColumn(
  header: string,
  field?: ClientColumn["field"],
  subheader?: string,
): ClientColumn {
  return subheader ? { header, subheader, ...(field ? { field } : {}) } : { header, ...(field ? { field } : {}) };
}

function reasonColumn(header: string, reasonCode: string): ClientColumn {
  return { header, reasonCode };
}

function totalColumn(header: string, total: keyof ClientBlockCells): ClientColumn {
  return { header, total };
}

/** Writes each group total on its latest exported row only. */
function clientBlockTotals(complete: ProductionRecord[], rows: ProductionRecord[]): Map<string, ClientBlockCells> {
  const rowIds = new Set(rows.map((record) => record.id));
  const assigned = new Map<string, ClientBlockCells>();
  const assign = (members: ProductionRecord[], patch: ClientBlockCells) => {
    const visible = members.filter((record) => rowIds.has(record.id)).sort(comparePlantOrder);
    const anchor = visible[visible.length - 1];
    if (!anchor) return;
    assigned.set(anchor.id, { ...assigned.get(anchor.id), ...patch });
  };

  const byItem = new Map<string, ProductionRecord[]>();
  complete.forEach((record) => {
    const list = byItem.get(shiftItemGroupKey(record));
    if (list) list.push(record);
    else byItem.set(shiftItemGroupKey(record), [record]);
  });
  byItem.forEach((members) => {
    const total = shiftItemTotals(members)[0];
    if (!total) return;
    const patch: ClientBlockCells = {
      totalProduction: total.totalProduction,
      totalActual: total.totalActual,
      totalRejections: total.totalRejections,
      totalOffShots: total.totalOffShots,
      totalNC: total.totalNC,
      actualPlusNC: total.actualPlusNC,
    };
    if (total.rejectionPct != null) patch.rejectionPct = total.rejectionPct;
    assign(members, patch);
  });

  const byShift = new Map<string, ProductionRecord[]>();
  complete.forEach((record) => {
    const list = byShift.get(shiftGroupKey(record));
    if (list) list.push(record);
    else byShift.set(shiftGroupKey(record), [record]);
  });
  byShift.forEach((members) => {
    const balance = shiftShotBalances(members)[0];
    if (balance?.shortageExcess == null) return;
    assign(members, { shortageExcess: balance.shortageExcess });
  });
  return assigned;
}

const CLIENT_PREFIX: ClientColumn[] = [
  clientColumn("MACHINE NAME", "machine"),
  clientColumn("DATE", "date"),
  clientColumn("SHIFT SUPERVISIORS", "shiftSupervisor"),
  clientColumn("TOTAL SHOT WEIGHT AS PER THE UTILIZATION", "totalShotWeight"),
  clientColumn("SHOT WEIGHT", "shotWeight"),
  clientColumn("CASTING WEIGHT", "castingWeight"),
  clientColumn("OPERATORS", "operator"),
  clientColumn("SHIFT", "shiftLabel"),
  clientColumn("ITEM CODE", "itemCode"),
  clientColumn("PART NAME", "partLabel"),
  clientColumn("CAVITY", "cavity"),
  clientColumn("TARGET", "target"),
  clientColumn("HOURS", "hoursText"),
  clientColumn("OFF SHOTS", "offShots"),
];

function clientConsumables(plungerHeader: string): ClientColumn[] {
  return [
    clientColumn("INGOT USED(ALLOY)", "ingotAlloy"),
    clientColumn("HEAT NO", "heatNumber"),
    clientColumn("DIE COAT IN LTRS", "dieCoatLitres"),
    clientColumn("SHOT BEADS IN KGS", "shotBeadsKg"),
    clientColumn("PLUNGER SIZE", "plungerSize"),
    clientColumn(plungerHeader, "plungerLife"),
  ];
}

const CLIENT_MACHINE_COLUMNS: Record<string, ClientColumn[]> = {
  "120t": [
    ...CLIENT_PREFIX,
    clientColumn("PROD SHOT", "production"),
    clientColumn("OKSHOT", "actualShots"),
    clientColumn("REJ SHOT", "rejectedShots"),
    clientColumn("NO OF QTY", "quantity"),
    clientColumn("NO OF REJ", "rejectedQuantity"),
    clientColumn("SACRIFICE", "startupOnShot", "STARTUP ON SHOT"),
    clientColumn("", "blowHoleCheck", "BLOW HOLE CHECK"),
    clientColumn("", "proofMachining", "PROOF MACHINING"),
    clientColumn("", "concentricityCheck", "CONCENTRICITY CHECK"),
    reasonColumn("NON FILLING", "NON_FILLING"),
    reasonColumn("DRAG / WELD MARK", "DRAG_WELD_MARK"),
    reasonColumn("BISCUIT LOW OR HIGH", "BISCUIT_LOW_OR_HIGH"),
    reasonColumn("BLOW HOLE", "BLOW_HOLE"),
    reasonColumn("BEND", "BEND"),
    reasonColumn("BUBBLE", "BUBBLE"),
    reasonColumn("DAMAGE", "DAMAGE"),
    reasonColumn("UNDER CUT", "UNDER_CUT"),
    reasonColumn("PIN CUT", "PIN_CUT"),
    reasonColumn("BLACK MARK", "BLACK_MARK"),
    reasonColumn("COLD SHOT", "COLD_SHOT"),
    reasonColumn("RUNNER CUT", "RUNNER_CUT"),
    reasonColumn("LEG CUT", "LEG_CUT"),
    reasonColumn("LEG CATCHUP", "LEG_CATCHUP"),
    reasonColumn("CHIPOFF", "CHIPOFF"),
    reasonColumn("CRACK", "CRACK"),
    reasonColumn("FLOW MARK", "FLOW_MARK"),
    reasonColumn("PIN PROJECTION", "PIN_PROJECTION"),
    clientColumn("REWORK QTY", "reworkQuantity"),
    clientColumn("REWORK REASON", "reworkReason"),
    clientColumn("NC", "ncQuantity"),
    clientColumn("TOTAL SHOTS PRODUCED AS PER DIE", "totalShotsAsPerDie"),
    totalColumn("TOTAL SHOTS PRODUCED", "totalProduction"),
    totalColumn("ACTUAL", "totalActual"),
    clientColumn("TOTAL SHOTS AS PER COUNTER/MACHINE", "machineCounterShots"),
    totalColumn("SHORTAGE / EXCESS", "shortageExcess"),
    clientColumn("REASON", "idleReason"),
    clientColumn("IDEL HRS", "estimatedDowntimeMinutes"),
    totalColumn("TOTAL REJ", "totalRejections"),
    totalColumn("REJ  %", "rejectionPct"),
    totalColumn("TOTAL OFF SHOTS", "totalOffShots"),
    totalColumn("TOTAL NO OF NC", "totalNC"),
    totalColumn("ACTUAL+NC", "actualPlusNC"),
    ...clientConsumables("PLUNGER CHANGED AND LIFE STATUS"),
  ],
  "150t": [
    ...CLIENT_PREFIX,
    clientColumn("ON OK SHOTS", "production"),
    clientColumn("ACTUAL", "actualShots"),
    clientColumn("REJ SHOT", "rejectedShots"),
    clientColumn("NO OF QTY", "quantity"),
    clientColumn("NO OF REJ", "rejectedQuantity"),
    clientColumn("SACRIFICE", "startupOnShot", "STARTUP ON SHOT"),
    clientColumn("", "blowHoleCheck", "BLOW HOLE CHECK"),
    clientColumn("", "proofMachining", "PROOF MACHINING"),
    clientColumn("", "concentricityCheck", "cc"),
    reasonColumn("NON FILLING", "NON_FILLING"),
    reasonColumn("DRAG MARK", "DRAG_MARK"),
    reasonColumn("BISCUIT LOW OR HIGH", "BISCUIT_LOW_OR_HIGH"),
    reasonColumn("BLOW HOLE", "BLOW_HOLE"),
    reasonColumn("BEND", "BEND"),
    reasonColumn("BUBBLE", "BUBBLE"),
    reasonColumn("CRACK", "CRACK"),
    reasonColumn("DAMAGE", "DAMAGE"),
    reasonColumn("UNDER CUT", "UNDER_CUT"),
    reasonColumn("PIN CUT", "PIN_CUT"),
    reasonColumn("BLACK MARK", "BLACK_MARK"),
    reasonColumn("COLD SHOT", "COLD_SHOT"),
    reasonColumn("RUNNER CUT", "RUNNER_CUT"),
    reasonColumn("FLASH", "FLASH"),
    reasonColumn("SHINKAGE", "SHINKAGE"),
    reasonColumn("LEG CUT", "LEG_CUT"),
    reasonColumn("DIEMANTION ISSUE", "DIEMANTION_ISSUE"),
    reasonColumn("FLOW MARK", "FLOW_MARK"),
    clientColumn("NO OF NC", "ncQuantity"),
    clientColumn("TOTAL SHOTS PRODUCED AS PER DIE", "totalShotsAsPerDie"),
    totalColumn("TOTAL SHOTS PRODUCED", "totalProduction"),
    totalColumn("ACTUAL", "totalActual"),
    clientColumn("TOTAL SHOTS AS PER COUNTER/MACHINE", "machineCounterShots"),
    totalColumn("SHORTAGE / EXCESS", "shortageExcess"),
    clientColumn("Reason for IDLE", "idleReason"),
    clientColumn("IDEL HRS", "estimatedDowntimeMinutes"),
    totalColumn("TOTAL REJ", "totalRejections"),
    totalColumn("REJ  %", "rejectionPct"),
    totalColumn("TOTAL OFF SHOTS", "totalOffShots"),
    totalColumn("TOTAL NO OF NC", "totalNC"),
    totalColumn("ACTUAL+NC", "actualPlusNC"),
    ...clientConsumables("PLUNGER CHANGED STATUS"),
  ],
  "180t": [
    ...CLIENT_PREFIX,
    clientColumn("ON OK SHOTS", "production"),
    clientColumn("ACTUAL", "actualShots"),
    clientColumn("REJ SHOT", "rejectedShots"),
    clientColumn("NO OF QTY", "quantity"),
    clientColumn("NO OF REJ", "rejectedQuantity"),
    clientColumn("SACRIFICE", "startupOnShot", "STARTUP ON SHOT"),
    clientColumn("", "blowHoleCheck", "BLOW HOLE CHECK"),
    clientColumn("", "proofMachining", "PROOF MACHINING Buffing"),
    clientColumn("", "concentricityCheck", "CONCENTRICITY CHECK"),
    reasonColumn("NON FILLING", "NON_FILLING"),
    reasonColumn("DRAG WELD MARK", "DRAG_WELD_MARK_PLAIN"),
    reasonColumn("BISCUIT LOW OR HIGH", "BISCUIT_LOW_OR_HIGH"),
    reasonColumn("BLOW HOLE", "BLOW_HOLE"),
    reasonColumn("BEND", "BEND"),
    reasonColumn("BUBBLE", "BUBBLE"),
    reasonColumn("DAMAGE", "DAMAGE"),
    reasonColumn("UNDER CUT", "UNDER_CUT"),
    reasonColumn("PIN CUT", "PIN_CUT"),
    reasonColumn("BLACK MARK", "BLACK_MARK"),
    reasonColumn("COLD SHOT", "COLD_SHOT"),
    reasonColumn("RUNNER CUT", "RUNNER_CUT"),
    reasonColumn("LEG CUT", "LEG_CUT"),
    reasonColumn("LOGO CATCHUP", "LOGO_CATCHUP"),
    reasonColumn("PIN PROJECTION", "PIN_PROJECTION"),
    reasonColumn("PIN DEPRESSION", "PIN_DEPRESSION"),
    reasonColumn("FLOW MARK", "FLOW_MARK"),
    clientColumn("REWORK QTY", "reworkQuantity"),
    clientColumn("REWORK REASON", "reworkReason"),
    clientColumn("TOTAL SHOTS PRODUCED AS PER DIE", "totalShotsAsPerDie"),
    totalColumn("TOTAL SHOTS PRODUCED", "totalProduction"),
    totalColumn("ACTUAL", "totalActual"),
    clientColumn("TOTAL SHOTS AS PER COUNTER/MACHINE", "machineCounterShots"),
    totalColumn("SHORTAGE / EXCESS", "shortageExcess"),
    clientColumn("IDEL CODE", "idleReason"),
    clientColumn("IDLE HRS", "estimatedDowntimeMinutes"),
    totalColumn("TOTAL REJ", "totalRejections"),
    totalColumn("REJ  %", "rejectionPct"),
    totalColumn("TOTAL OFF SHOTS", "totalOffShots"),
    totalColumn("TOTAL NO OF NC", "totalNC"),
    totalColumn("ACTUAL+NC", "actualPlusNC"),
    ...clientConsumables("PLUNGER CHANGED STATUS"),
  ],
  "420t-i": [
    ...CLIENT_PREFIX,
    clientColumn("ON OK SHOTS", "production"),
    clientColumn("ACTUAL", "actualShots"),
    clientColumn("REJ SHOT", "rejectedShots"),
    clientColumn("NO OF QTY", "quantity"),
    clientColumn("NO OF REJ", "rejectedQuantity"),
    clientColumn("SACRIFICE", "startupOnShot", "STARTUP ON SHOT"),
    clientColumn("", "blowHoleCheck", "BLOW HOLE CHECK"),
    clientColumn("", "proofMachining", "PROOF MACHINING"),
    clientColumn(""),
    reasonColumn("NON FILLING", "NON_FILLING"),
    reasonColumn("DRAG / WELD MARK", "DRAG_WELD_MARK"),
    reasonColumn("BISCUIT LOW OR HIGH", "BISCUIT_LOW_OR_HIGH"),
    reasonColumn("BLOW HOLE", "BLOW_HOLE"),
    reasonColumn("BEND", "BEND"),
    reasonColumn("BUBBLE", "BUBBLE"),
    reasonColumn("DAMAGE", "DAMAGE"),
    reasonColumn("UNDER CUT", "UNDER_CUT"),
    reasonColumn("PIN CUT", "PIN_CUT"),
    reasonColumn("BLACK MARK", "BLACK_MARK"),
    reasonColumn("MISMATCH", "MISMATCH"),
    reasonColumn("RUNNER CUT", "RUNNER_CUT"),
    reasonColumn("LEG CUT", "LEG_CUT"),
    reasonColumn("COLD SHOT", "COLD_SHOT"),
    reasonColumn("METAL CHIPOFF", "METAL_CHIPOFF"),
    reasonColumn("CRACK", "CRACK"),
    reasonColumn("PIN DEPRESSION", "PIN_DEPRESSION"),
    reasonColumn("PIN PROJECTION", "PIN_PROJECTION"),
    reasonColumn("FLOW MARK", "FLOW_MARK"),
    clientColumn("REWORK QTY", "reworkQuantity"),
    clientColumn("REWORK REASON", "reworkReason"),
    clientColumn("TOTAL SHOTS PRODUCED AS PER DIE", "totalShotsAsPerDie"),
    totalColumn("TOTAL SHOTS PRODUCED", "totalProduction"),
    totalColumn("ACTUAL", "totalActual"),
    clientColumn("TOTAL SHOTS AS PER COUNTER/MACHINE", "machineCounterShots"),
    totalColumn("SHORTAGE / EXCESS", "shortageExcess"),
    clientColumn("IDEL CODE", "idleReason"),
    clientColumn("IDLE HRS", "estimatedDowntimeMinutes"),
    totalColumn("TOTAL REJ", "totalRejections"),
    totalColumn("REJ  %", "rejectionPct"),
    totalColumn("TOTAL OFF SHOTS", "totalOffShots"),
    totalColumn("TOTAL NO OF NC", "totalNC"),
    totalColumn("ACTUAL+NC", "actualPlusNC"),
    ...clientConsumables("PLUNGER CHANGED STATUS"),
  ],
  "420t-ii": [
    ...CLIENT_PREFIX,
    clientColumn("PRODUCTION SHOT", "production"),
    clientColumn("ACTUAL", "actualShots"),
    clientColumn("REJ SHOT", "rejectedShots"),
    clientColumn("Reason of Rejection"),
    clientColumn("NO OF QTY", "quantity"),
    clientColumn("NO OF REJ", "rejectedQuantity"),
    clientColumn("SACRIFICE", "startupOnShot", "STARTUP ON SHOT"),
    clientColumn("", "blowHoleCheck", "BLOW HOLE CHECK"),
    clientColumn("", "proofMachining", "PROOF MACHINING"),
    clientColumn("", "concentricityCheck", "CONCENTRICITY CHECK"),
    reasonColumn("NON FILLING", "NON_FILLING"),
    reasonColumn("DRAG / WELD MARK", "DRAG_WELD_MARK"),
    reasonColumn("BISCUIT LOW OR HIGH", "BISCUIT_LOW_OR_HIGH"),
    reasonColumn("BLOW HOLE", "BLOW_HOLE"),
    reasonColumn("BEND", "BEND"),
    reasonColumn("BUBBLE", "BUBBLE"),
    reasonColumn("DAMAGE / CRACK", "DAMAGE_CRACK"),
    reasonColumn("UNDER CUT", "UNDER_CUT"),
    reasonColumn("PIN CUT", "PIN_CUT"),
    reasonColumn("BLACK MARK", "BLACK_MARK"),
    reasonColumn("COLD SHOT", "COLD_SHOT"),
    reasonColumn("RUNNER CUT", "RUNNER_CUT"),
    reasonColumn("LEG CUT", "LEG_CUT"),
    reasonColumn("FLOW MARK", "FLOW_MARK"),
    reasonColumn("PIN PROJECTION", "PIN_PROJECTION"),
    reasonColumn("PIN DEPRESSION", "PIN_DEPRESSION"),
    reasonColumn("BLOW CUTTING", "BLOW_CUTTING"),
    reasonColumn("PIN CHECK CUTTING", "PIN_CHECK_CUTTING"),
    reasonColumn("CUTTING", "CUTTING"),
    reasonColumn("METAL CHIP UP", "METAL_CHIP_UP"),
    clientColumn("REWORK REASON", "reworkReason"),
    clientColumn("REWORK QTY", "reworkQuantity"),
    clientColumn("TOTAL SHOTS PRODUCED AS PER DIE", "totalShotsAsPerDie"),
    totalColumn("TOTAL SHOTS PRODUCED", "totalProduction"),
    totalColumn("ACTUAL", "totalActual"),
    clientColumn("TOTAL SHOTS AS PER COUNTER/MACHINE", "machineCounterShots"),
    totalColumn("SHORTAGE / EXCESS", "shortageExcess"),
    clientColumn("IDLE CODE", "idleReason"),
    clientColumn("IDLE HRS", "estimatedDowntimeMinutes"),
    totalColumn("TOTAL REJ", "totalRejections"),
    totalColumn("REJ  %", "rejectionPct"),
    totalColumn("TOTAL OFF SHOTS", "totalOffShots"),
    totalColumn("TOTAL NO OF NC", "totalNC"),
    totalColumn("ACTUAL+NC", "actualPlusNC"),
    ...clientConsumables("PLUNGER CHANGED STATUS"),
  ],
  "800t": [
    ...CLIENT_PREFIX,
    clientColumn("ON OK SHOTS", "production"),
    clientColumn("ACTUAL", "actualShots"),
    clientColumn("REJ SHOT", "rejectedShots"),
    clientColumn("NO OF QTY", "quantity"),
    clientColumn("NO OF REJ", "rejectedQuantity"),
    clientColumn("SACRIFICE", "startupOnShot", "Startup on shot"),
    clientColumn("", "blowHoleCheck", "Blow hole check"),
    clientColumn("", "proofMachining", "PRROF MACHINING"),
    reasonColumn("NON FILLING", "NON_FILLING"),
    reasonColumn("DRAG", "DRAG"),
    reasonColumn("BISCUIT LOW OR HIGH", "BISCUIT_LOW_OR_HIGH"),
    reasonColumn("BLOW HOLE", "BLOW_HOLE"),
    reasonColumn("BEND", "BEND"),
    reasonColumn("BUBBLE", "BUBBLE"),
    reasonColumn("DAMAGE", "DAMAGE"),
    reasonColumn("UNDER CUT", "UNDER_CUT"),
    reasonColumn("PIN CUT", "PIN_CUT"),
    reasonColumn("BLACK MARK", "BLACK_MARK"),
    reasonColumn("COLD SHOT", "COLD_SHOT"),
    reasonColumn("CHIPP OFF", "CHIPP_OFF"),
    reasonColumn("CRACK", "CRACK"),
    reasonColumn("RUNNER CUT", "RUNNER_CUT"),
    reasonColumn("LEG CUT", "LEG_CUT"),
    reasonColumn("SHINKAGE", "SHINKAGE"),
    reasonColumn("PIN PROJECTION", "PIN_PROJECTION"),
    clientColumn("NO OF NC", "ncQuantity"),
    clientColumn("TOTAL SHOTS PRODUCED AS PER DIE", "totalShotsAsPerDie"),
    totalColumn("TOTAL SHOTS PRODUCED", "totalProduction"),
    totalColumn("ACTUAL", "totalActual"),
    clientColumn("TOTAL SHOTS AS PER COUNTER/MACHINE", "machineCounterShots"),
    totalColumn("SHORTAGE / EXCESS", "shortageExcess"),
    clientColumn("IDLE CODE", "idleReason"),
    clientColumn("IDLE HRS", "estimatedDowntimeMinutes"),
    totalColumn("TOTAL REJ", "totalRejections"),
    totalColumn("REJ  %", "rejectionPct"),
    totalColumn("TOTAL OFF SHOTS", "totalOffShots"),
    totalColumn("TOTAL NO OF NC", "totalNC"),
    totalColumn("ACTUAL+NC", "actualPlusNC"),
    ...clientConsumables("PLUNGER CHANGED STATUS"),
  ],
};

function clientShiftLabel(shift: string): string {
  const normalized = normalizeShift(shift);
  if (normalized === "Shift A") return "A";
  if (normalized === "Shift B") return "B";
  return shift;
}

function clientCellValue(
  record: ProductionRecord,
  column: ClientColumn,
  life: number | undefined,
  totals?: ClientBlockCells,
): string | number {
  if (column.total) {
    const value = totals?.[column.total];
    return typeof value === "number" && Number.isFinite(value) ? value : "";
  }
  if (column.reasonCode) {
    const entry = record.rejectionEntries?.find((item) => item.reasonCode === column.reasonCode);
    return entry ? entry.quantity : "";
  }
  switch (column.field) {
    case "shiftLabel":
      return clientShiftLabel(record.shift);
    case "hoursText":
      return record.hoursEntry || (typeof record.hours === "number" ? record.hours : "");
    case "production":
      return record.productionShots ?? record.actual;
    case "actualShots": {
      const value = record.actualShots ?? record.goodShots;
      return typeof value === "number" ? value : "";
    }
    case "partLabel":
      return record.partName || record.part || "";
    case "plungerLife":
      return typeof record.historicalPlungerLife === "number" ? record.historicalPlungerLife : "";
    case undefined:
      return "";
    default: {
      const value = record[column.field];
      if (typeof value === "number" || typeof value === "string") return value;
      if (typeof value === "boolean") return value ? "Changed" : "Not changed";
      return "";
    }
  }
}

function clientSheetRows(
  machineId: string,
  complete: ProductionRecord[],
  rows: ProductionRecord[],
  life: Map<string, number>,
): unknown[][] {
  const columns = CLIENT_MACHINE_COLUMNS[machineId] ?? [];
  const machine = IMPORT_MACHINE_SHEETS.find((item) => item.id === machineId);
  const totals = clientBlockTotals(complete, rows);
  return [
    [machine?.name ?? ""],
    [],
    columns.map((column) => column.header),
    columns.map((column) => column.subheader ?? ""),
    ...rows.map((record) => columns.map((column) => clientCellValue(record, column, life.get(record.id), totals.get(record.id)))),
  ];
}

/** Six machine sheets in the October workbook column order. Each block total is written once. */
export async function buildClientWorkbook(records: ProductionRecord[], rows: ProductionRecord[] = records): Promise<ArrayBuffer> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const life = plungerLifeByRecordId(records);
  IMPORT_MACHINE_SHEETS.forEach((machine) => {
    const machineRows = rows.filter(
      (record) => record.machineId === machine.id || machineIdFromName(record.machine) === machine.id,
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet(clientSheetRows(machine.id, records, machineRows, life)),
      machine.name,
    );
  });
  const written = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer | Uint8Array | number[];
  if (written instanceof ArrayBuffer) return written;
  const bytes = written instanceof Uint8Array ? written : Uint8Array.from(written);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

export function downloadClientWorkbook(
  records: ProductionRecord[],
  filename: string,
  rows: ProductionRecord[] = records,
): Promise<void> {
  const buffer = buildClientWorkbook(records, rows);
  return buffer.then((workbookBuffer) => {
    const blob = new Blob([workbookBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  });
}

export async function downloadExcel(rows: Record<string, string | number>[], filename: string): Promise<void> {
  if (rows.length === 0) return;
  const XLSX = await import("xlsx");
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Report");
  XLSX.writeFile(workbook, filename);
}
