import { matchItem } from "@/lib/item-master";
import { formatOeePercent } from "@/lib/oee";
import { normalizeShift, type ProductionRecord } from "@/lib/production-data";

/**
 * Filter OEE for one date, machine, shift, and item code.
 * Production shots and the hourly target come from production records.
 * Available minutes, measured idle, and the six rejection inputs are entered.
 * Standard shots are hourly target × worked minutes / 60 for that group, then summed.
 */
export type OeeSliceInput = {
  id: string;
  date: string;
  machineId: string;
  shift: string;
  itemCode: string;
  availableMinutes: number | null;
  idleMinutes: number | null;
  pdcRejections: number | null;
  fiRejections: number | null;
  reworkNc: number | null;
  qcRejections: number | null;
  mcRejections: number | null;
  shortage: number | null;
};

export type OeeDieIdle = {
  date: string;
  machineId: string;
  shift: string;
  itemCode: string;
  minutes: number;
};

export type OeeFilterStatus = "complete" | "incomplete" | "empty";

export type OeeFilterResult = {
  status: OeeFilterStatus;
  oee: number | null;
  utilisation: number | null;
  performance: number | null;
  quality: number | null;
  productionShots: number;
  standardShots: number | null;
  workedMinutes: number | null;
  availableMinutes: number | null;
  idleMinutes: number | null;
  overallRejections: number | null;
  groups: number;
  completeGroups: number;
  missing: string[];
  /** Uncapped calculation retained for troubleshooting, including values above 100%. */
  rawOee: number | null;
};

const REJECTION_FIELDS = [
  ["pdcRejections", "rejection at PDC"],
  ["fiRejections", "rejection at FI"],
  ["reworkNc", "rework / NC"],
  ["qcRejections", "rejection at QC"],
  ["mcRejections", "rejection at MC"],
  ["shortage", "OEE shortage"],
] as const;

export function oeeSliceKey(date: string, machineId: string, shift: string, itemCode: string): string {
  return [
    date.trim(),
    machineId.trim().toLowerCase(),
    normalizeShift(shift).toLowerCase(),
    itemCode.trim().toLowerCase(),
  ].join("|");
}

export function productionShotCount(record: Pick<ProductionRecord, "actual" | "productionShots">): number | null {
  const raw = typeof record.productionShots === "number" ? record.productionShots : record.actual;
  return Number.isFinite(raw) ? raw : null;
}

function positiveTarget(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

export function hourlyTargetForRecord(record: Pick<ProductionRecord, "hourlyTarget" | "itemCode" | "part">): number | null {
  if (typeof record.hourlyTarget === "number") return positiveTarget(record.hourlyTarget);
  return positiveTarget(matchItem(record.itemCode || record.part)?.hourlyTarget);
}

export function itemCodeForRecord(record: Pick<ProductionRecord, "itemCode" | "part">): string {
  return (record.itemCode || matchItem(record.itemCode || record.part)?.itemCode || "").trim();
}

/** Uses the existing item match. An unmatched code is kept as typed. */
export function resolveItemCode(value: string): string {
  const trimmed = value.trim();
  return matchItem(trimmed)?.itemCode || trimmed;
}

export type SliceProductionFacts = {
  recordCount: number;
  productionShots: number;
  hourlyTarget: number | null;
  targetConflict: boolean;
};

export function productionFactsForSlice(
  records: ProductionRecord[],
  machineId: string,
  date: string,
  shift: string,
  itemCode: string,
): SliceProductionFacts {
  const key = oeeSliceKey(date, machineId, shift, resolveItemCode(itemCode));
  const matched = records.filter((record) => {
    const code = itemCodeForRecord(record);
    if (!code) return false;
    return oeeSliceKey(record.date, record.machineId, record.shift, code) === key;
  });
  const targets = new Set<number>();
  let productionShots = 0;
  for (const record of matched) {
    const shots = productionShotCount(record);
    if (shots != null) productionShots += shots;
    const target = hourlyTargetForRecord(record);
    if (target != null) targets.add(target);
  }
  return {
    recordCount: matched.length,
    productionShots,
    hourlyTarget: targets.size === 1 ? Array.from(targets)[0]! : null,
    targetConflict: targets.size > 1,
  };
}

type Group = {
  key: string;
  productionShots: number;
  targets: Set<number>;
  shotsMissing: boolean;
  itemMissing: boolean;
  reworkNc: number | null;
  reworkNcMissing: boolean;
};

function groupRecords(records: ProductionRecord[]): Group[] {
  const groups = new Map<string, Group>();
  records.forEach((record, index) => {
    const itemCode = itemCodeForRecord(record);
    const key = itemCode
      ? oeeSliceKey(record.date, record.machineId, record.shift, itemCode)
      : `missing-item|${index}`;
    const group = groups.get(key) ?? {
      key,
      productionShots: 0,
      targets: new Set<number>(),
      shotsMissing: false,
      itemMissing: !itemCode,
      reworkNc: 0,
      reworkNcMissing: false,
    };
    const shots = productionShotCount(record);
    if (shots == null) group.shotsMissing = true;
    else group.productionShots += shots;
    const target = hourlyTargetForRecord(record);
    if (target != null) group.targets.add(target);
    if (typeof record.reworkQuantity === "number" && Number.isFinite(record.reworkQuantity)) {
      group.reworkNc = (group.reworkNc ?? 0) + record.reworkQuantity;
    } else {
      group.reworkNcMissing = true;
    }
    groups.set(key, group);
  });
  return Array.from(groups.values(), (group) => ({
    ...group,
    reworkNc: group.reworkNcMissing ? null : group.reworkNc,
  }));
}

function dieMinutesFor(key: string, entries: OeeDieIdle[]): number | null {
  const matched = entries.filter((entry) => {
    if (!entry.date?.trim() || !entry.machineId?.trim() || !entry.shift?.trim() || !entry.itemCode?.trim()) return false;
    if (!Number.isFinite(entry.minutes) || entry.minutes < 0) return false;
    return oeeSliceKey(entry.date, entry.machineId, entry.shift, entry.itemCode) === key;
  });
  if (matched.length === 0) return null;
  return matched.reduce((sum, entry) => sum + entry.minutes, 0);
}

function nonNegative(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export function aggregateFilteredOee(
  records: ProductionRecord[],
  slices: OeeSliceInput[],
  dieIdle: OeeDieIdle[],
): OeeFilterResult {
  const empty: OeeFilterResult = {
    status: "empty",
    oee: null,
    utilisation: null,
    performance: null,
    quality: null,
    productionShots: 0,
    standardShots: null,
    workedMinutes: null,
    availableMinutes: null,
    idleMinutes: null,
    overallRejections: null,
    groups: 0,
    completeGroups: 0,
    missing: [],
    rawOee: null,
  };
  if (records.length === 0) return empty;

  const sliceByKey = new Map<string, OeeSliceInput>();
  slices.forEach((slice) => {
    if (!slice.date?.trim() || !slice.machineId?.trim() || !slice.shift?.trim() || !slice.itemCode?.trim()) return;
    sliceByKey.set(oeeSliceKey(slice.date, slice.machineId, slice.shift, slice.itemCode), slice);
  });

  const groups = groupRecords(records);
  const missing = new Set<string>();
  let completeGroups = 0;
  let productionShots = 0;
  let availableMinutes = 0;
  let idleMinutes = 0;
  let standardShots = 0;
  let overallRejections = 0;

  for (const group of groups) {
    productionShots += group.productionShots;
    if (group.itemMissing) {
      missing.add("item code");
      continue;
    }
    const slice = sliceByKey.get(group.key);
    const available = nonNegative(slice?.availableMinutes);
    const enteredIdle = nonNegative(slice?.idleMinutes);
    const dieIdleMinutes = dieMinutesFor(group.key, dieIdle);
    const idle = enteredIdle != null ? enteredIdle : dieIdleMinutes;
    const target = group.targets.size === 1 ? Array.from(group.targets)[0]! : null;
    let ready = true;

    if (available == null || available <= 0) {
      missing.add("available minutes");
      ready = false;
    }
    if (idle == null) {
      missing.add("measured idle minutes");
      ready = false;
    }
    if (group.targets.size > 1) {
      missing.add("hourly target");
      ready = false;
    } else if (target == null) {
      missing.add("hourly target");
      ready = false;
    }
    if (group.shotsMissing || group.productionShots <= 0) {
      missing.add("production shots");
      ready = false;
    }

    let rejectionSum = 0;
    for (const [field, label] of REJECTION_FIELDS) {
      const value = field === "reworkNc"
        ? nonNegative(group.reworkNc) ?? nonNegative(slice?.reworkNc)
        : nonNegative(slice?.[field]);
      if (value == null) {
        missing.add(label);
        ready = false;
      } else {
        rejectionSum += value;
      }
    }

    if (!ready || available == null || idle == null || target == null) continue;
    const worked = available - idle;
    const standard = (target * worked) / 60;
    if (standard === 0) {
      missing.add("standard shots");
      continue;
    }
    completeGroups += 1;
    availableMinutes += available;
    idleMinutes += idle;
    standardShots += standard;
    overallRejections += rejectionSum;
  }

  const missingList = Array.from(missing);
  if (completeGroups !== groups.length || missingList.length > 0 || standardShots === 0) {
    return {
      ...empty,
      status: "incomplete",
      productionShots,
      groups: groups.length,
      completeGroups,
      missing: missingList,
    };
  }

  const workedMinutes = availableMinutes - idleMinutes;
  const utilisation = workedMinutes / availableMinutes;
  const performance = productionShots / standardShots;
  const quality = (productionShots - overallRejections) / productionShots;
  const rawOee = utilisation * performance * quality;
  return {
    status: "complete",
    oee: rawOee,
    rawOee,
    utilisation,
    performance,
    quality,
    productionShots,
    standardShots,
    workedMinutes,
    availableMinutes,
    idleMinutes,
    overallRejections,
    groups: groups.length,
    completeGroups,
    missing: [],
  };
}

export function filteredOeePercent(result: OeeFilterResult): string {
  if (result.status !== "complete") return "N/A";
  return result.rawOee != null && result.rawOee > 1 ? "Verify OEE inputs" : formatOeePercent(result.oee);
}

export function describeFilteredOee(result: OeeFilterResult): string {
  if (result.status === "empty") return "No production records in this filter.";
  if (result.status === "incomplete") {
    const missing = result.missing.length ? result.missing.join(", ") : "required inputs";
    return `Incomplete: ${result.completeGroups} of ${result.groups} item groups are ready. Missing ${missing}. This is not an overall OEE.`;
  }
  if (result.rawOee != null && result.rawOee > 1) {
    return `Verify OEE inputs. Raw calculated OEE ${formatOeePercent(result.rawOee)}. Utilisation ${formatOeePercent(result.utilisation)} · Performance ${formatOeePercent(result.performance)} · OEE quality ${formatOeePercent(result.quality)}.`;
  }
  return `Filtered OEE. Utilisation ${formatOeePercent(result.utilisation)} · Performance ${formatOeePercent(result.performance)} · OEE quality ${formatOeePercent(result.quality)}.`;
}

export function formatOeeMinutes(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "N/A";
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}
