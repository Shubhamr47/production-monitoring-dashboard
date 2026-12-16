export const PRODUCTION_ADD_DRAFT_STORAGE_PREFIX = "hpdc_production_add_draft_v1";

export type OeeEntryDraft = Record<
  "availableMinutes" | "idleMinutes" | "pdcRejections" | "fiRejections" | "reworkNc" | "qcRejections" | "mcRejections" | "shortage",
  string
>;

export type ProductionAddDraft = {
  date: string;
  machine: string;
  shift: string;
  time: string;
  supervisor: string;
  operator: string;
  itemCode: string;
  selectedSourceRow: number | null;
  target: string;
  targetOverridden: boolean;
  hours: string;
  offShots: string;
  productionShots: string;
  actualShots: string;
  machineCounter: string;
  reasonRows: Array<{ reasonCode: string; quantity: string }>;
  rejectionComment: string;
  sacrificeRows: Array<{ field: string; quantity: string }>;
  reworkQuantity: string;
  reworkReason: string;
  ncQuantity: string;
  idleCode: string;
  ingotAlloy: string;
  heatNumber: string;
  dieCoat: string;
  shotBeads: string;
  plungerSize: string;
  plungerStatus: string;
  plungerOpening: string;
  consumablesOpen: boolean;
  oeeNumbers: OeeEntryDraft;
};

export function productionAddDraftStorageKey(username?: string | null): string {
  const identity = username?.trim().toLowerCase() || "anonymous";
  return `${PRODUCTION_ADD_DRAFT_STORAGE_PREFIX}:${encodeURIComponent(identity)}`;
}

export function readProductionAddDraft(key: string): ProductionAddDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as ProductionAddDraft : null;
  } catch {
    return null;
  }
}

export function writeProductionAddDraft(key: string, draft: ProductionAddDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Keep the form usable when browser storage is unavailable.
  }
}

export function clearProductionAddDraft(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Keep the form usable when browser storage is unavailable.
  }
}
