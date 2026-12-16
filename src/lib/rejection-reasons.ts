import { OPERATOR_REJECTION_CODES, QUALITY_REJECTION_CODES } from "@/lib/master-data";

/**
 * Rejection names are the column headers on the six machine sheets.
 * A machine only offers the headers present on its own sheet.
 * Operator and quality codes from DATA.xlsx are added after those headers.
 */
export type RejectionReason = {
  code: string;
  label: string;
};

export const DEMO_REJECTION_REASONS: RejectionReason[] = [
  { code: "NON_FILLING", label: "NON FILLING" },
  { code: "DRAG_WELD_MARK", label: "DRAG / WELD MARK" },
  { code: "DRAG_MARK", label: "DRAG MARK" },
  { code: "DRAG_WELD_MARK_PLAIN", label: "DRAG WELD MARK" },
  { code: "DRAG", label: "DRAG" },
  { code: "BISCUIT_LOW_OR_HIGH", label: "BISCUIT LOW OR HIGH" },
  { code: "BLOW_HOLE", label: "BLOW HOLE" },
  { code: "BEND", label: "BEND" },
  { code: "BUBBLE", label: "BUBBLE" },
  { code: "DAMAGE", label: "DAMAGE" },
  { code: "CRACK", label: "CRACK" },
  { code: "DAMAGE_CRACK", label: "DAMAGE / CRACK" },
  { code: "UNDER_CUT", label: "UNDER CUT" },
  { code: "PIN_CUT", label: "PIN CUT" },
  { code: "BLACK_MARK", label: "BLACK MARK" },
  { code: "COLD_SHOT", label: "COLD SHOT" },
  { code: "RUNNER_CUT", label: "RUNNER CUT" },
  { code: "LEG_CUT", label: "LEG CUT" },
  { code: "LEG_CATCHUP", label: "LEG CATCHUP" },
  { code: "CHIPOFF", label: "CHIPOFF" },
  { code: "FLOW_MARK", label: "FLOW MARK" },
  { code: "PIN_PROJECTION", label: "PIN PROJECTION" },
  { code: "FLASH", label: "FLASH" },
  { code: "SHINKAGE", label: "SHINKAGE" },
  { code: "DIEMANTION_ISSUE", label: "DIEMANTION ISSUE" },
  { code: "LOGO_CATCHUP", label: "LOGO CATCHUP" },
  { code: "PIN_DEPRESSION", label: "PIN DEPRESSION" },
  { code: "MISMATCH", label: "MISMATCH" },
  { code: "METAL_CHIPOFF", label: "METAL CHIPOFF" },
  { code: "BLOW_CUTTING", label: "BLOW CUTTING" },
  { code: "PIN_CHECK_CUTTING", label: "PIN CHECK CUTTING" },
  { code: "CUTTING", label: "CUTTING" },
  { code: "METAL_CHIP_UP", label: "METAL CHIP UP" },
  { code: "CHIPP_OFF", label: "CHIPP OFF" },
];

const SHARED = [
  "NON_FILLING",
  "BISCUIT_LOW_OR_HIGH",
  "BLOW_HOLE",
  "BEND",
  "BUBBLE",
  "UNDER_CUT",
  "PIN_CUT",
  "BLACK_MARK",
  "COLD_SHOT",
  "RUNNER_CUT",
  "LEG_CUT",
] as const;

export const MACHINE_REJECTION_REASON_CODES: Record<string, readonly string[]> = {
  "120t": [...SHARED, "DRAG_WELD_MARK", "DAMAGE", "LEG_CATCHUP", "CHIPOFF", "CRACK", "FLOW_MARK", "PIN_PROJECTION"],
  "150t": [...SHARED, "DRAG_MARK", "CRACK", "DAMAGE", "FLASH", "SHINKAGE", "DIEMANTION_ISSUE", "FLOW_MARK"],
  "180t": [...SHARED, "DRAG_WELD_MARK_PLAIN", "DAMAGE", "LOGO_CATCHUP", "PIN_PROJECTION", "PIN_DEPRESSION", "FLOW_MARK"],
  "420t-i": [...SHARED, "DRAG_WELD_MARK", "DAMAGE", "MISMATCH", "METAL_CHIPOFF", "CRACK", "PIN_DEPRESSION", "PIN_PROJECTION", "FLOW_MARK"],
  "420t-ii": [...SHARED, "DRAG_WELD_MARK", "DAMAGE_CRACK", "FLOW_MARK", "PIN_PROJECTION", "PIN_DEPRESSION", "BLOW_CUTTING", "PIN_CHECK_CUTTING", "CUTTING", "METAL_CHIP_UP"],
  "800t": [...SHARED, "DRAG", "DAMAGE", "CHIPP_OFF", "CRACK", "SHINKAGE", "PIN_PROJECTION"],
};

export const WORKBOOK_REJECTION_CODES: RejectionReason[] = [
  ...OPERATOR_REJECTION_CODES.map((reason) => ({ code: reason.code, label: reason.label })),
  ...QUALITY_REJECTION_CODES.map((reason) => ({ code: reason.code, label: reason.label })),
];

export function rejectionReasonsForMachine(machineId: string): RejectionReason[] {
  const allowed = MACHINE_REJECTION_REASON_CODES[machineId];
  if (!allowed || allowed.length === 0) return [];
  const codes = new Set(allowed);
  return [
    ...DEMO_REJECTION_REASONS.filter((reason) => codes.has(reason.code)),
    ...WORKBOOK_REJECTION_CODES,
  ];
}

export function rejectionReasonLabel(code: string): string {
  return (
    DEMO_REJECTION_REASONS.find((reason) => reason.code === code)?.label ??
    WORKBOOK_REJECTION_CODES.find((reason) => reason.code === code)?.label ??
    code
  );
}
