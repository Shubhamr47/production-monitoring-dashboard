import { useEffect, useSyncExternalStore } from "react";

import { DEMO_IDLE_CODES } from "@/lib/idle-codes";
import type { OeeSliceInput } from "@/lib/oee-slices";
import { EMPTY_OEE_INPUTS, type OeeInputFields } from "@/lib/oee";

export const OEE_INPUTS_STORAGE_KEY = "hpdc_120t_oee_inputs_v1";
export const DIE_IDLE_STORAGE_KEY = "hpdc_die_idle_minutes_v1";
export const OEE_SLICES_STORAGE_KEY = "hpdc_oee_slices_v1";

export type DieIdleEntry = {
  id: string;
  date: string;
  machineId: string;
  shift: string;
  itemCode: string;
  idleCode: string;
  minutes: number;
};

const OEE_FIELDS = Object.keys(EMPTY_OEE_INPUTS) as (keyof OeeInputFields)[];
const SERVER_DIE_IDLE: DieIdleEntry[] = [];

let oeeInputs: OeeInputFields = EMPTY_OEE_INPUTS;
let dieIdle: DieIdleEntry[] = SERVER_DIE_IDLE;
let oeeSlices: OeeSliceInput[] = [];
let hydrated = false;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function sanitizeOeeInputs(value: unknown): OeeInputFields {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const next: OeeInputFields = { ...EMPTY_OEE_INPUTS };
  OEE_FIELDS.forEach((key) => {
    const raw = source[key];
    next[key] = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
  });
  return next;
}

export function sanitizeDieIdle(value: unknown): DieIdleEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const entry = row as Partial<DieIdleEntry>;
    if (!entry.id || !entry.date?.trim() || !entry.machineId?.trim() || !entry.shift?.trim() || !entry.itemCode?.trim() || !entry.idleCode) {
      return [];
    }
    if (typeof entry.minutes !== "number" || !Number.isFinite(entry.minutes)) return [];
    if (!DEMO_IDLE_CODES.some((code) => code.code === entry.idleCode)) return [];
    return [{
      id: entry.id,
      date: entry.date.trim(),
      machineId: entry.machineId.trim().toLowerCase(),
      shift: entry.shift.trim(),
      itemCode: entry.itemCode.trim(),
      idleCode: entry.idleCode,
      minutes: entry.minutes,
    }];
  });
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function sanitizeOeeSlices(value: unknown): OeeSliceInput[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, OeeSliceInput>();
  value.forEach((row) => {
    if (!row || typeof row !== "object") return;
    const entry = row as Partial<OeeSliceInput>;
    if (!entry.id || !entry.date?.trim() || !entry.machineId?.trim() || !entry.shift?.trim() || !entry.itemCode?.trim()) return;
    byId.set(entry.id, {
      id: entry.id,
      date: entry.date.trim(),
      machineId: entry.machineId.trim().toLowerCase(),
      shift: entry.shift.trim(),
      itemCode: entry.itemCode.trim(),
      availableMinutes: finiteOrNull(entry.availableMinutes),
      idleMinutes: finiteOrNull(entry.idleMinutes),
      pdcRejections: finiteOrNull(entry.pdcRejections),
      fiRejections: finiteOrNull(entry.fiRejections),
      reworkNc: finiteOrNull(entry.reworkNc),
      qcRejections: finiteOrNull(entry.qcRejections),
      mcRejections: finiteOrNull(entry.mcRejections),
      shortage: finiteOrNull(entry.shortage),
    });
  });
  return Array.from(byId.values());
}

export function hydrateWorkbookEntries(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const storedOee = localStorage.getItem(OEE_INPUTS_STORAGE_KEY);
    if (storedOee) oeeInputs = sanitizeOeeInputs(JSON.parse(storedOee));
    const storedIdle = localStorage.getItem(DIE_IDLE_STORAGE_KEY);
    if (storedIdle) dieIdle = sanitizeDieIdle(JSON.parse(storedIdle));
    const storedSlices = localStorage.getItem(OEE_SLICES_STORAGE_KEY);
    if (storedSlices) oeeSlices = sanitizeOeeSlices(JSON.parse(storedSlices));
  } catch {
    oeeInputs = EMPTY_OEE_INPUTS;
    dieIdle = SERVER_DIE_IDLE;
    oeeSlices = [];
  }
  emit();
}

function persistOee(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(OEE_INPUTS_STORAGE_KEY, JSON.stringify(oeeInputs));
}

function persistDieIdle(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(DIE_IDLE_STORAGE_KEY, JSON.stringify(dieIdle));
}

function readStoredSlices(): OeeSliceInput[] {
  if (typeof window === "undefined") return oeeSlices;
  try {
    const raw = localStorage.getItem(OEE_SLICES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeOeeSlices(JSON.parse(raw));
  } catch {
    return [];
  }
}

function persistSlices(next: OeeSliceInput[]): void {
  oeeSlices = next;
  if (typeof window === "undefined") return;
  localStorage.setItem(OEE_SLICES_STORAGE_KEY, JSON.stringify(oeeSlices));
}

export function saveOeeInputs(next: OeeInputFields): void {
  oeeInputs = sanitizeOeeInputs(next);
  persistOee();
  emit();
}

export function measuredIdleFromEntries(entries: DieIdleEntry[]): number | null {
  if (entries.length === 0) return null;
  return entries.reduce((sum, entry) => sum + entry.minutes, 0);
}

/** Entered idle minutes win. Die-wise minutes fill the idle input only while that input is blank. */
export function oeeInputsWithMeasuredIdle(inputs: OeeInputFields, entries: DieIdleEntry[]): OeeInputFields {
  if (typeof inputs.idleMinutes === "number") return inputs;
  const measured = measuredIdleFromEntries(entries);
  if (measured == null) return inputs;
  return { ...inputs, idleMinutes: measured };
}

export function addDieIdleEntry(entry: {
  date: string;
  machineId: string;
  shift: string;
  itemCode: string;
  idleCode: string;
  minutes: number;
}): string | null {
  const date = entry.date.trim();
  const machineId = entry.machineId.trim().toLowerCase();
  const shift = entry.shift.trim();
  const itemCode = entry.itemCode.trim();
  if (!date) return "Date is required.";
  if (!machineId) return "Machine is required.";
  if (!shift) return "Shift is required.";
  if (!itemCode) return "Item code is required.";
  if (!DEMO_IDLE_CODES.some((code) => code.code === entry.idleCode)) return "Choose an idle code from the master list.";
  if (!Number.isFinite(entry.minutes) || entry.minutes < 0) return "Minutes must be zero or greater.";
  dieIdle = [
    ...dieIdle,
    {
      id: `die-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      machineId,
      shift,
      itemCode,
      idleCode: entry.idleCode,
      minutes: entry.minutes,
    },
  ];
  persistDieIdle();
  emit();
  return null;
}

export function saveOeeSlice(slice: OeeSliceInput): void {
  const [saved] = sanitizeOeeSlices([slice]);
  if (!saved) return;
  persistSlices([...readStoredSlices().filter((item) => item.id !== saved.id), saved]);
  emit();
}

export function removeOeeSlice(id: string): void {
  persistSlices(readStoredSlices().filter((item) => item.id !== id));
  emit();
}

export function removeDieIdleEntry(id: string): void {
  dieIdle = dieIdle.filter((entry) => entry.id !== id);
  persistDieIdle();
  emit();
}

export function useWorkbookEntries() {
  const inputs = useSyncExternalStore(subscribe, () => oeeInputs, () => EMPTY_OEE_INPUTS);
  const entries = useSyncExternalStore(subscribe, () => dieIdle, () => SERVER_DIE_IDLE);
  const slices = useSyncExternalStore(subscribe, () => oeeSlices, () => []);
  useEffect(() => {
    hydrateWorkbookEntries();
  }, []);
  return {
    inputs,
    dieIdle: entries,
    slices,
    saveOeeInputs,
    saveOeeSlice,
    removeOeeSlice,
    addDieIdleEntry,
    removeDieIdleEntry,
  };
}
