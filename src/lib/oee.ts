/**
 * 120T OEE from the October workbook total column.
 * Utilisation is minutes worked / available minutes.
 * Performance is actual shots / standard shots. Standard shots are entered,
 * or calculated as (hourly target / 60) × minutes worked.
 * Quality is (actual shots − PDC − FI − rework/NC − QC − MC − shortage) / actual shots.
 * Blank rejection components are left out of that sum. Off shots and PDC sacrifice are not included.
 * OEE is quality × performance × utilisation. A missing factor leaves OEE blank.
 */

export const OEE_MACHINE_ID = "120t";

/** The saved 120T figure is one October total. A date, shift, or part filter must not present it as that slice. */
export function monthlyOeeApplies(filters: { date: string; shift: string; machine: string; part?: string }): boolean {
  const part = filters.part || "all";
  return filters.date === "all"
    && filters.shift === "all"
    && part === "all"
    && (filters.machine === "all" || filters.machine === OEE_MACHINE_ID);
}

export type OeeInputFields = {
  availableMinutes: number | null;
  idleMinutes: number | null;
  hourlyTarget: number | null;
  standardShots: number | null;
  actualShots: number | null;
  pdcRejections: number | null;
  fiRejections: number | null;
  reworkNc: number | null;
  qcRejections: number | null;
  mcRejections: number | null;
  shortage: number | null;
};

export const EMPTY_OEE_INPUTS: OeeInputFields = {
  availableMinutes: null,
  idleMinutes: null,
  hourlyTarget: null,
  standardShots: null,
  actualShots: null,
  pdcRejections: null,
  fiRejections: null,
  reworkNc: null,
  qcRejections: null,
  mcRejections: null,
  shortage: null,
};

/** Column C of 120 T OEE OCT-2026. C66 and C84 are blank in the workbook. */
export const OCTOBER_120T_OEE_TOTALS: OeeInputFields = {
  availableMinutes: 44520,
  idleMinutes: 3805,
  hourlyTarget: null,
  standardShots: 42086.16666666667,
  actualShots: 39351,
  pdcRejections: 893,
  fiRejections: 1399.82,
  reworkNc: 33,
  qcRejections: 718.5,
  mcRejections: 0,
  shortage: null,
};

export type WorkbookOee = {
  minutesWorked: number | null;
  utilisation: number | null;
  standardShots: number | null;
  performance: number | null;
  overallRejections: number | null;
  acceptedShots: number | null;
  quality: number | null;
  oee: number | null;
  missing: string[];
};

function finite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function calculateWorkbookOee(input: OeeInputFields): WorkbookOee {
  const missing: string[] = [];
  const available = finite(input.availableMinutes) ? input.availableMinutes : null;
  const idle = finite(input.idleMinutes) ? input.idleMinutes : null;
  let minutesWorked: number | null = null;
  let utilisation: number | null = null;
  if (available == null || available <= 0) missing.push("available minutes");
  if (idle == null) missing.push("measured idle minutes");
  if (available != null && available > 0 && idle != null) {
    minutesWorked = available - idle;
    utilisation = minutesWorked / available;
  }

  let standardShots: number | null = finite(input.standardShots) ? input.standardShots : null;
  if (standardShots == null && finite(input.hourlyTarget) && minutesWorked != null) {
    standardShots = (input.hourlyTarget / 60) * minutesWorked;
  }
  if (standardShots == null || standardShots === 0) missing.push("standard shots or hourly target");

  const actualShots = finite(input.actualShots) ? input.actualShots : null;
  if (actualShots == null) missing.push("actual shots");
  const performance = actualShots != null && standardShots != null && standardShots !== 0
    ? actualShots / standardShots
    : null;

  const supplied = [
    input.pdcRejections,
    input.fiRejections,
    input.reworkNc,
    input.qcRejections,
    input.mcRejections,
    input.shortage,
  ].filter(finite);
  const overallRejections = supplied.length > 0 ? supplied.reduce((sum, value) => sum + value, 0) : null;
  if (overallRejections == null) missing.push("rejection inputs");
  if (actualShots === 0) missing.push("actual shots above zero");

  const acceptedShots = actualShots != null && actualShots !== 0 && overallRejections != null
    ? actualShots - overallRejections
    : null;
  const quality = acceptedShots != null && actualShots ? acceptedShots / actualShots : null;
  const oee = utilisation != null && performance != null && quality != null
    ? quality * performance * utilisation
    : null;

  return {
    minutesWorked,
    utilisation,
    standardShots,
    performance,
    overallRejections,
    acceptedShots,
    quality,
    oee,
    missing,
  };
}

export function formatOeePercent(fraction: number | null): string {
  if (fraction == null || !Number.isFinite(fraction)) return "N/A";
  return `${(fraction * 100).toFixed(2)}%`;
}

/** Saved column C inputs. This is not the OEE of the current filters. */
export const HISTORICAL_120T_OEE_SOURCE =
  "Saved column C inputs on the 120T OEE sheet. Not the filtered OEE.";

export function historical120TOeePercent(): string {
  return formatOeePercent(calculateWorkbookOee(OCTOBER_120T_OEE_TOTALS).oee);
}
