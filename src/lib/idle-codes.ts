import { IDEAL_CODES } from "@/lib/master-data";

export type IdleCode = {
  code: string;
  reason: string;
};

export const DEMO_IDLE_CODES: IdleCode[] = IDEAL_CODES.map((item) => ({
  code: item.code,
  reason: item.reason,
}));

const STORED_IDLE_CODES: IdleCode[] = [
  { code: "SENSOR_ISSUE", reason: "Sensor Issue" },
  { code: "PLAN_STOP", reason: "Plan Stop" },
  { code: "MACHINE_BREAKDOWN", reason: "Machine Breakdown" },
  { code: "MATERIAL_UNAVAILABLE", reason: "Material Unavailable" },
  { code: "DIE_CHANGE", reason: "Die Change" },
  { code: "METAL_CLEANING", reason: "Metal Cleaning/Die Polish" },
  { code: "NO_ISSUE", reason: "No Issue" },
];

export function idleReasonForCode(code: string): string {
  return DEMO_IDLE_CODES.find((item) => item.code === code)?.reason
    ?? STORED_IDLE_CODES.find((item) => item.code === code)?.reason
    ?? "";
}
