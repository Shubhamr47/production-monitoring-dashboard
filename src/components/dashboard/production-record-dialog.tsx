import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CalendarIcon, ChevronsUpDown, Factory } from "lucide-react";
import { toast } from "sonner";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useProductionData } from "@/context/production-data-context";
import { DEMO_INGOT_ALLOYS, PLUNGER_CHANGED, PLUNGER_UNCHANGED } from "@/lib/consumables";
import { DEMO_IDLE_CODES, idleReasonForCode } from "@/lib/idle-codes";
import { ITEM_MASTER, matchItem, partLabel, searchItems, type ItemMasterRecord } from "@/lib/item-master";
import { itemMasterExtra } from "@/lib/item-master-extras";
import {
  calculateDisposition,
  calculateProductionFigures,
  demoMachines,
  estimateDowntimeMinutes,
  formatIdleHours,
  hasStoredRejection,
  hourSlotLabel,
  hourSlotsForShift,
  knownShiftSupervisors,
  latestPlungerOpening,
  machineIdFromName,
  normalizeShift,
  parseHoursEntry,
  plungerLifeByRecordId,
  rejectionCount,
  operatorQaFieldsForSave,
  rejectionFieldsForSave,
  roundProductionNumber,
  SACRIFICE_TYPES,
  shiftItemTotalFor,
  shortageExcessFor,
  validateRejectionEntries,
  type ProductionRecord,
  type RejectionEntry,
  type SacrificeField,
} from "@/lib/production-data";
import { rejectionReasonLabel, rejectionReasonsForMachine } from "@/lib/rejection-reasons";
import { oeeSliceKey, resolveItemCode, type OeeSliceInput } from "@/lib/oee-slices";
import { useWorkbookEntries } from "@/lib/workbook-entry-store";
import {
  clearProductionAddDraft,
  productionAddDraftStorageKey,
  readProductionAddDraft,
  writeProductionAddDraft,
  type OeeEntryDraft,
  type ProductionAddDraft,
} from "@/lib/production-record-draft";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recordToEdit?: ProductionRecord | null;
  onSuccess?: () => void;
};

type ReasonRow = { key: string; reasonCode: string; quantity: string };

let reasonRowSeq = 0;
function nextReasonKey(): string {
  reasonRowSeq += 1;
  return `reason-${reasonRowSeq}`;
}

type SacrificeRow = { key: string; field: SacrificeField | ""; quantity: string };

let sacrificeRowSeq = 0;
function nextSacrificeKey(): string {
  sacrificeRowSeq += 1;
  return `sacrifice-${sacrificeRowSeq}`;
}

function sacrificeQuantities(rows: SacrificeRow[]): Record<SacrificeField, number> {
  const values: Record<SacrificeField, number> = {
    startupOnShot: 0,
    blowHoleCheck: 0,
    proofMachining: 0,
    concentricityCheck: 0,
  };
  rows.forEach((row) => {
    if (!row.field) return;
    values[row.field] = Number(row.quantity) || 0;
  });
  return values;
}

function sacrificeRowsFromRecord(record: ProductionRecord): SacrificeRow[] {
  return SACRIFICE_TYPES.map((type) => ({
    key: nextSacrificeKey(),
    field: type.field,
    quantity: String(record[type.field] ?? 0),
  }));
}

function emptyRejectionRow(): ReasonRow {
  return { key: nextReasonKey(), reasonCode: "", quantity: "" };
}

function emptySacrificeRows(): SacrificeRow[] {
  return SACRIFICE_TYPES.map((type) => ({ key: nextSacrificeKey(), field: type.field, quantity: "0" }));
}

const SHIFT_OPTIONS = ["Shift A", "Shift B"];

function parseDateInput(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day);
}

function formatDateInput(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

function todayLocalDate(): string {
  return formatDateInput(new Date());
}

function formatDisplayDate(value: string): string {
  const parsed = parseDateInput(value);
  if (!parsed) return "Pick a date";
  return parsed.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function formatFigure(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

function requiredNumber(label: string, raw: string): { value: number; error?: string } {
  if (raw.trim() === "") return { value: 0, error: `${label} is required.` };
  const value = Number(raw);
  if (!Number.isFinite(value)) return { value: 0, error: `${label} must be a number.` };
  if (value < 0) return { value, error: `${label} cannot be negative.` };
  return { value };
}

function optionalOeeNumber(raw: string): number | null {
  if (!raw.trim()) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

type OeeEntryNumbers = Pick<OeeSliceInput,
  "availableMinutes" | "idleMinutes" | "pdcRejections" | "fiRejections" | "reworkNc" | "qcRejections" | "mcRejections" | "shortage"
>;

const EMPTY_OEE_ENTRY: OeeEntryDraft = {
  availableMinutes: "", idleMinutes: "", pdcRejections: "", fiRejections: "",
  reworkNc: "", qcRejections: "", mcRejections: "", shortage: "",
};

function DemoMark({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-1 rounded bg-muted px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
      Demo
    </span>
  );
}

export function ProductionRecordDialog({
  open,
  onOpenChange,
  recordToEdit,
  onSuccess,
}: Props) {
  const { addRecord, updateRecord, records, permissions, session, sessionReady } = useProductionData();
  const { slices: oeeSlices, saveOeeSlice } = useWorkbookEntries();
  const canEditFields = recordToEdit ? permissions.editRecords : permissions.addRecords;

  const [date, setDate] = useState(todayLocalDate());
  const [dateOpen, setDateOpen] = useState(false);
  const [machine, setMachine] = useState("");
  const [shift, setShift] = useState("");
  const [time, setTime] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [operator, setOperator] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [itemOpen, setItemOpen] = useState(false);
  const [itemSearch, setItemSearch] = useState("");
  const [partName, setPartName] = useState("");
  const [shotWeight, setShotWeight] = useState<number | null>(null);
  const [castingWeight, setCastingWeight] = useState<number | null>(null);
  const [cavity, setCavity] = useState<number | null>(null);
  const [hourlyTarget, setHourlyTarget] = useState<number | null>(null);
  const [selectedSourceRow, setSelectedSourceRow] = useState<number | null>(null);
  const [hours, setHours] = useState("");
  const [target, setTarget] = useState("");
  const [targetOverridden, setTargetOverridden] = useState(false);
  const [offShots, setOffShots] = useState("");
  const [productionShots, setProductionShots] = useState("");
  const [actualShots, setActualShots] = useState("");
  const [machineCounter, setMachineCounter] = useState("");
  const [reasonRows, setReasonRows] = useState<ReasonRow[]>([]);
  const [rejectionComment, setRejectionComment] = useState("");
  const [sacrificeRows, setSacrificeRows] = useState<SacrificeRow[]>([]);
  const [reworkQuantity, setReworkQuantity] = useState("");
  const [reworkReason, setReworkReason] = useState("");
  const [ncQuantity, setNcQuantity] = useState("");
  const [idleCode, setIdleCode] = useState("");
  const [idleCodeOpen, setIdleCodeOpen] = useState(false);
  const [ingotAlloy, setIngotAlloy] = useState("");
  const [heatNumber, setHeatNumber] = useState("");
  const [dieCoat, setDieCoat] = useState("");
  const [shotBeads, setShotBeads] = useState("");
  const [plungerSize, setPlungerSize] = useState("");
  const [plungerStatus, setPlungerStatus] = useState(PLUNGER_UNCHANGED);
  const [plungerOpening, setPlungerOpening] = useState("");
  const [consumablesOpen, setConsumablesOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oeeNumbers, setOeeNumbers] = useState<OeeEntryDraft>(EMPTY_OEE_ENTRY);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const restoredDraftOeeKey = useRef<string | null>(null);
  const pauseDraftWrite = useRef(false);
  const skipNextOeeSync = useRef(false);
  const draftStorageKey = productionAddDraftStorageKey(session?.username);

  const applyItem = (item: ItemMasterRecord) => {
    setSelectedSourceRow(item.sourceRow);
    setItemCode(item.itemCode);
    setPartName(item.partName);
    setShotWeight(item.shotWeight);
    setCastingWeight(item.castingWeight);
    setCavity(item.cavity);
    setHourlyTarget(item.hourlyTarget);
    setPlungerSize(item.plungerSize);
    setTarget(item.hourlyTarget == null ? "" : String(item.hourlyTarget));
    setTargetOverridden(false);
    setItemSearch("");
    setItemOpen(false);
  };

  const matchingItems = useMemo(() => searchItems(itemSearch), [itemSearch]);

  const resetAddRecordForm = () => {
    setDate(todayLocalDate());
    setMachine("");
    setShift("");
    setTime("");
    setSupervisor("");
    setOperator("");
    setItemCode("");
    setPartName("");
    setShotWeight(null);
    setCastingWeight(null);
    setCavity(null);
    setHourlyTarget(null);
    setSelectedSourceRow(null);
    setTarget("");
    setTargetOverridden(false);
    setHours("");
    setOffShots("");
    setProductionShots("");
    setActualShots("");
    setMachineCounter("");
    setReasonRows([emptyRejectionRow()]);
    setRejectionComment("");
    setSacrificeRows(emptySacrificeRows());
    setReworkQuantity("");
    setReworkReason("");
    setNcQuantity("");
    setIdleCode("");
    setIngotAlloy("");
    setHeatNumber("");
    setDieCoat("");
    setShotBeads("");
    setPlungerStatus(PLUNGER_UNCHANGED);
    setPlungerOpening("");
    setPlungerSize("");
    setFormError("");
    setOeeNumbers(EMPTY_OEE_ENTRY);
    setItemOpen(false);
    setDateOpen(false);
    setConsumablesOpen(false);
  };

  const restoreAddRecordDraft = (draft: ProductionAddDraft) => {
    setDate(draft.date || todayLocalDate());
    setMachine(draft.machine || "");
    setShift(draft.shift || "");
    setTime(draft.time || "");
    setSupervisor(draft.supervisor || "");
    setOperator(draft.operator || "");
    const item = ITEM_MASTER.find((candidate) => candidate.sourceRow === draft.selectedSourceRow)
      ?? (draft.itemCode ? matchItem(draft.itemCode) : undefined);
    if (item) applyItem(item);
    else {
      setSelectedSourceRow(null);
      setItemCode(draft.itemCode || "");
      setPartName("");
      setShotWeight(null);
      setCastingWeight(null);
      setCavity(null);
      setHourlyTarget(null);
    }
    setSelectedSourceRow(item?.sourceRow ?? draft.selectedSourceRow ?? null);
    setTarget(draft.targetOverridden
      ? draft.target || ""
      : item?.hourlyTarget != null
        ? String(item.hourlyTarget)
        : draft.target || "");
    setTargetOverridden(Boolean(draft.targetOverridden));
    setHours(draft.hours || "");
    setOffShots(draft.offShots || "");
    setProductionShots(draft.productionShots || "");
    setActualShots(draft.actualShots || "");
    setMachineCounter(draft.machineCounter || "");
    const restoredReasons = (draft.reasonRows ?? []).map((row) => ({ ...row, key: nextReasonKey() }));
    setReasonRows(restoredReasons.length ? restoredReasons : [emptyRejectionRow()]);
    setRejectionComment(draft.rejectionComment || "");
    setSacrificeRows(SACRIFICE_TYPES.map((type) => ({
      key: nextSacrificeKey(),
      field: type.field,
      quantity: draft.sacrificeRows?.find((row) => row.field === type.field)?.quantity ?? "0",
    })));
    setReworkQuantity(draft.reworkQuantity || "");
    setReworkReason(draft.reworkReason || "");
    setNcQuantity(draft.ncQuantity || "");
    setIdleCode(draft.idleCode || "");
    setIngotAlloy(draft.ingotAlloy || "");
    setHeatNumber(draft.heatNumber || "");
    setDieCoat(draft.dieCoat || "");
    setShotBeads(draft.shotBeads || "");
    setPlungerSize(draft.plungerSize || item?.plungerSize || "");
    setPlungerStatus(draft.plungerStatus || PLUNGER_UNCHANGED);
    setPlungerOpening(draft.plungerOpening || "");
    setConsumablesOpen(Boolean(draft.consumablesOpen));
    setOeeNumbers(draft.oeeNumbers ?? EMPTY_OEE_ENTRY);

    const machineId = machineIdFromName(draft.machine || "");
    const itemCode = item?.itemCode || draft.itemCode;
    const oeeItemCode = itemCode ? resolveItemCode(itemCode) : "";
    restoredDraftOeeKey.current = draft.date && draft.shift && machineId && oeeItemCode
      ? oeeSliceKey(draft.date, machineId, draft.shift, oeeItemCode)
      : "";
  };

  useEffect(() => {
    if (!open) return;
    setFormError("");
    if (recordToEdit) {
      setDraftHydrated(false);
      restoredDraftOeeKey.current = null;
      skipNextOeeSync.current = false;
      const storedCode = recordToEdit.itemCode || "";
      const codeMatches = ITEM_MASTER.filter((row) => row.itemCode !== "" && row.itemCode === storedCode);
      const uniqueItem = codeMatches.length === 1 ? codeMatches[0] : undefined;
      const storedMatch = uniqueItem ?? matchItem(recordToEdit.itemCode || recordToEdit.part);
      setSelectedSourceRow(recordToEdit.itemSourceRow ?? uniqueItem?.sourceRow ?? null);
      setDate(recordToEdit.date);
      setMachine(recordToEdit.machine);
      setShift(normalizeShift(recordToEdit.shift));
      setTime(recordToEdit.time ?? "");
      setSupervisor(recordToEdit.shiftSupervisor || "");
      setOperator(recordToEdit.operator || "");
      setItemCode(recordToEdit.itemCode || storedMatch?.itemCode || "");
      setPartName(recordToEdit.partName || storedMatch?.partName || "");
      setShotWeight(recordToEdit.shotWeight ?? storedMatch?.shotWeight ?? null);
      setCastingWeight(recordToEdit.castingWeight ?? storedMatch?.castingWeight ?? null);
      setCavity(recordToEdit.cavity ?? storedMatch?.cavity ?? null);
      setHourlyTarget(recordToEdit.hourlyTarget ?? storedMatch?.hourlyTarget ?? null);
      setHours(recordToEdit.hoursEntry || (recordToEdit.hours == null ? "" : String(recordToEdit.hours)));
      setTarget(String(recordToEdit.target));
      setTargetOverridden(recordToEdit.targetOverridden ?? recordToEdit.hours == null);
      setOffShots(recordToEdit.offShots == null ? "" : String(recordToEdit.offShots));
      setProductionShots(String(recordToEdit.productionShots ?? recordToEdit.actual ?? ""));
      const okShots = recordToEdit.actualShots ?? recordToEdit.goodShots;
      setActualShots(okShots == null ? "" : String(okShots));
      setMachineCounter(recordToEdit.machineCounterShots == null ? "" : String(recordToEdit.machineCounterShots));
      const savedReasons = (recordToEdit.rejectionEntries ?? []).map((entry) => ({
          key: nextReasonKey(),
          reasonCode: entry.reasonCode,
          quantity: String(entry.quantity),
        }));
      setReasonRows(savedReasons.length > 0 ? savedReasons : [emptyRejectionRow()]);
      setRejectionComment(recordToEdit.rejectionComment ?? "");
      setSacrificeRows(sacrificeRowsFromRecord(recordToEdit));
      setReworkQuantity(recordToEdit.reworkQuantity == null ? "" : String(recordToEdit.reworkQuantity));
      setReworkReason(recordToEdit.reworkReason ?? "");
      setNcQuantity(recordToEdit.ncQuantity == null ? "" : String(recordToEdit.ncQuantity));
      setIdleCode(recordToEdit.idleCode ?? "");
      setIngotAlloy(recordToEdit.ingotAlloy ?? "");
      setHeatNumber(recordToEdit.heatNumber ?? "");
      setDieCoat(recordToEdit.dieCoatLitres == null ? "" : String(recordToEdit.dieCoatLitres));
      setShotBeads(recordToEdit.shotBeadsKg == null ? "" : String(recordToEdit.shotBeadsKg));
      setPlungerSize(recordToEdit.plungerSize ?? "");
      setPlungerStatus(recordToEdit.plungerChanged ? PLUNGER_CHANGED : PLUNGER_UNCHANGED);
      setPlungerOpening(recordToEdit.plungerOpeningBalance == null ? "" : String(recordToEdit.plungerOpeningBalance));
      setConsumablesOpen(
        !canEditFields ||
          Boolean(recordToEdit.ingotAlloy || recordToEdit.heatNumber || recordToEdit.dieCoatLitres != null || recordToEdit.shotBeadsKg != null || recordToEdit.plungerSize || recordToEdit.plungerChanged),
      );
      return;
    }
    if (!sessionReady) return;
    pauseDraftWrite.current = true;
    skipNextOeeSync.current = true;
    setDraftHydrated(false);
    restoredDraftOeeKey.current = null;
    const savedDraft = readProductionAddDraft(draftStorageKey);
    if (savedDraft) restoreAddRecordDraft(savedDraft);
    else resetAddRecordForm();
    setConsumablesOpen(savedDraft ? Boolean(savedDraft.consumablesOpen) : !canEditFields);
    setDraftHydrated(true);
  }, [open, recordToEdit, canEditFields, sessionReady, draftStorageKey]);

  const parsedHours = hours.trim() === "" ? null : parseHoursEntry(hours);
  const plannedHourValue = parsedHours && !parsedHours.error ? parsedHours.value : null;

  const preview = useMemo(() => {
    const parsedTarget = target.trim() === "" ? hourlyTarget : Number(target);
    if (hourlyTarget == null || cavity == null || shotWeight == null || parsedTarget == null || !Number.isFinite(parsedTarget)
      || !hours.trim() || !target.trim() || !productionShots.trim() || !actualShots.trim() || !offShots.trim()) return null;
    return calculateProductionFigures({
      hourlyTarget,
      hours: plannedHourValue ?? 0,
      targetOverride: parsedTarget,
      productionShots: Number(productionShots) || 0,
      actualShots: Number(actualShots) || 0,
      offShots: Number(offShots) || 0,
      cavity,
      shotWeight,
    });
  }, [hourlyTarget, plannedHourValue, hours, target, productionShots, actualShots, offShots, cavity, shotWeight]);

  const machineReasons = rejectionReasonsForMachine(machineIdFromName(machine));
  const shiftSlots = hourSlotsForShift(shift);
  const timeOptions = !time || shiftSlots.some((slot) => slot.value === time)
    ? shiftSlots
    : [{ value: time, label: hourSlotLabel(time) }, ...shiftSlots];
  const supervisorOptions = useMemo(() => {
    const names = knownShiftSupervisors(records);
    const current = supervisor.trim();
    if (current && !names.includes(current)) return [current, ...names];
    return names;
  }, [records, supervisor]);
  const sacrificePreview = useMemo(() => sacrificeQuantities(sacrificeRows), [sacrificeRows]);
  const dispositionPreview = useMemo(() => calculateDisposition({
    entries: reasonRows.map((row) => ({ quantity: Number(row.quantity) || 0 })),
    ...sacrificePreview,
    reworkQuantity: Number(reworkQuantity) || 0,
    ncQuantity: Number(ncQuantity) || 0,
    actualShots: Number(actualShots) || 0,
  }), [reasonRows, sacrificePreview, reworkQuantity, ncQuantity, actualShots]);

  const listedIdleReason = idleReasonForCode(idleCode);
  const idleReason = listedIdleReason || (recordToEdit?.idleCode === idleCode ? (recordToEdit.idleReason ?? "") : "");
  const idleOptions = idleCode && !DEMO_IDLE_CODES.some((item) => item.code === idleCode)
    ? [{ code: idleCode, reason: idleReason || idleCode }, ...DEMO_IDLE_CODES]
    : DEMO_IDLE_CODES;
  const downtimePreview = useMemo(() => estimateDowntimeMinutes({
    hours: plannedHourValue,
    target: Number(target),
    productionShots: productionShots.trim() === "" ? Number.NaN : Number(productionShots),
    offShots: offShots.trim() === "" ? Number.NaN : Number(offShots),
  }), [plannedHourValue, target, productionShots, offShots]);

  const draftId = recordToEdit?.id ?? "__draft__";
  const draftMachineId = machineIdFromName(machine);
  const validSelectedItem = ITEM_MASTER.some((item) => item.itemCode && item.itemCode === itemCode && item.sourceRow === selectedSourceRow);
  const resolvedOeeItemCode = validSelectedItem ? resolveItemCode(itemCode) : "";
  const currentOeeKey = date.trim() && shift.trim() && draftMachineId && resolvedOeeItemCode
    ? oeeSliceKey(date, draftMachineId, shift, resolvedOeeItemCode)
    : "";
  const draftSnapshot = useMemo<ProductionAddDraft>(() => ({
    date,
    machine,
    shift,
    time,
    supervisor,
    operator,
    itemCode,
    selectedSourceRow,
    target,
    targetOverridden,
    hours,
    offShots,
    productionShots,
    actualShots,
    machineCounter,
    reasonRows: reasonRows.map(({ reasonCode, quantity }) => ({ reasonCode, quantity })),
    rejectionComment,
    sacrificeRows: sacrificeRows.map(({ field, quantity }) => ({ field, quantity })),
    reworkQuantity,
    reworkReason,
    ncQuantity,
    idleCode,
    ingotAlloy,
    heatNumber,
    dieCoat,
    shotBeads,
    plungerSize,
    plungerStatus,
    plungerOpening,
    consumablesOpen,
    oeeNumbers,
  }), [
    date, machine, shift, time, supervisor, operator, itemCode, selectedSourceRow, target,
    targetOverridden, hours, offShots, productionShots, actualShots, machineCounter, reasonRows,
    rejectionComment, sacrificeRows, reworkQuantity, reworkReason, ncQuantity, idleCode,
    ingotAlloy, heatNumber, dieCoat, shotBeads, plungerSize, plungerStatus, plungerOpening,
    consumablesOpen, oeeNumbers,
  ]);

  useEffect(() => {
    if (!open || recordToEdit || !sessionReady || !draftHydrated) return;
    if (pauseDraftWrite.current) {
      pauseDraftWrite.current = false;
      return;
    }
    const hasDraftContent =
      draftSnapshot.date !== todayLocalDate() ||
      Boolean(draftSnapshot.machine || draftSnapshot.shift || draftSnapshot.time || draftSnapshot.supervisor || draftSnapshot.operator || draftSnapshot.itemCode) ||
      Boolean(draftSnapshot.hours || draftSnapshot.offShots || draftSnapshot.productionShots || draftSnapshot.actualShots || draftSnapshot.machineCounter || draftSnapshot.target) ||
      draftSnapshot.reasonRows.some((row) => row.reasonCode || row.quantity.trim()) ||
      Boolean(draftSnapshot.rejectionComment || draftSnapshot.reworkQuantity || draftSnapshot.reworkReason || draftSnapshot.ncQuantity || draftSnapshot.idleCode) ||
      draftSnapshot.sacrificeRows.some((row) => row.quantity.trim() && Number(row.quantity) !== 0) ||
      Boolean(draftSnapshot.ingotAlloy || draftSnapshot.heatNumber || draftSnapshot.dieCoat || draftSnapshot.shotBeads || draftSnapshot.plungerSize || draftSnapshot.plungerOpening) ||
      draftSnapshot.plungerStatus !== PLUNGER_UNCHANGED ||
      Object.values(draftSnapshot.oeeNumbers).some((value) => value.trim() !== "");
    if (hasDraftContent) writeProductionAddDraft(draftStorageKey, draftSnapshot);
  }, [open, recordToEdit, sessionReady, draftHydrated, draftStorageKey, draftSnapshot]);

  useEffect(() => {
    if (!open) {
      setOeeNumbers(EMPTY_OEE_ENTRY);
      return;
    }
    if (skipNextOeeSync.current) {
      skipNextOeeSync.current = false;
      return;
    }
    if (restoredDraftOeeKey.current !== null) {
      if (!currentOeeKey && restoredDraftOeeKey.current) return;
      if (currentOeeKey === restoredDraftOeeKey.current) {
        restoredDraftOeeKey.current = null;
        return;
      }
      restoredDraftOeeKey.current = null;
    }
    if (!currentOeeKey) {
      setOeeNumbers(EMPTY_OEE_ENTRY);
      return;
    }
    const saved = oeeSlices.find((slice) => slice.id === currentOeeKey);
    setOeeNumbers(saved ? {
      availableMinutes: saved.availableMinutes == null ? "" : String(saved.availableMinutes),
      idleMinutes: saved.idleMinutes == null ? "" : String(saved.idleMinutes),
      pdcRejections: saved.pdcRejections == null ? "" : String(saved.pdcRejections),
      fiRejections: saved.fiRejections == null ? "" : String(saved.fiRejections),
      reworkNc: saved.reworkNc == null ? "" : String(saved.reworkNc),
      qcRejections: saved.qcRejections == null ? "" : String(saved.qcRejections),
      mcRejections: saved.mcRejections == null ? "" : String(saved.mcRejections),
      shortage: saved.shortage == null ? "" : String(saved.shortage),
    } : EMPTY_OEE_ENTRY);
  }, [open, currentOeeKey, oeeSlices]);

  const matchingOeeRecords = records.filter((record) =>
    oeeSliceKey(record.date, record.machineId, record.shift, record.itemCode || matchItem(record.part)?.itemCode || "") === currentOeeKey
      && record.id !== recordToEdit?.id,
  );
  const enteredRework = reworkQuantity.trim() === "" ? null : Number(reworkQuantity);
  const autoReworkNc = currentOeeKey && enteredRework != null && Number.isFinite(enteredRework) && enteredRework >= 0
    && matchingOeeRecords.every((record) => typeof record.reworkQuantity === "number" && Number.isFinite(record.reworkQuantity) && record.reworkQuantity >= 0)
    ? matchingOeeRecords.reduce((sum, record) => sum + (record.reworkQuantity ?? 0), enteredRework)
    : null;
  const shiftBalance = useMemo(() => {
    const counterValue = machineCounter.trim() === "" ? null : Number(machineCounter);
    const parsedOpening = plungerOpening.trim() === "" ? null : Number(plungerOpening);
    const openingValue = parsedOpening != null && Number.isFinite(parsedOpening) ? parsedOpening : null;
    const draft: ProductionRecord = {
      id: draftId,
      date,
      time,
      machineId: draftMachineId,
      machine,
      operator,
      part: partName,
      shift,
      target: Number(target) || 0,
      actual: Number(productionShots) || 0,
      goodShots: Number(actualShots) || 0,
      offShots: Number(offShots) || 0,
      operatorRejections: recordToEdit?.operatorRejections ?? 0,
      qaRejections: recordToEdit?.qaRejections ?? 0,
      source: "manual",
      productionShots: Number(productionShots) || 0,
      actualShots: Number(actualShots) || 0,
      itemCode,
      reworkQuantity: Number(reworkQuantity) || 0,
      ...(recordToEdit && typeof recordToEdit.rejectedShots === "number"
        ? { rejectedShots: recordToEdit.rejectedShots }
        : {}),
      ...(counterValue != null && Number.isFinite(counterValue) ? { machineCounterShots: counterValue } : {}),
      plungerChanged: plungerStatus === PLUNGER_CHANGED,
      ...(openingValue != null ? { plungerOpeningBalance: openingValue } : {}),
    };
    const merged = [...records.filter((record) => record.id !== draftId), draft];
    const group = shiftItemTotalFor(merged, draft);
    return {
      shortageExcess: shortageExcessFor(merged, draft),
      plungerLife: plungerLifeByRecordId(merged).get(draftId) ?? 0,
      totalNC: group?.totalNC ?? 0,
      actualPlusNC: group?.actualPlusNC ?? 0,
    };
  }, [records, recordToEdit, draftId, date, time, draftMachineId, machine, operator, partName, itemCode, shift, target, productionShots, actualShots, offShots, machineCounter, plungerStatus, plungerOpening, reworkQuantity]);

  const itemExtra = itemMasterExtra(itemCode);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && recordToEdit) {
      setDate(todayLocalDate());
      setMachine("");
      setShift("");
      setTime("");
      setSupervisor("");
      setOperator("");
      setItemCode("");
      setPartName("");
      setShotWeight(null);
      setCastingWeight(null);
      setCavity(null);
      setHourlyTarget(null);
      setSelectedSourceRow(null);
      setHours("");
      setTarget("");
      setTargetOverridden(false);
      setOffShots("");
      setProductionShots("");
      setActualShots("");
      setMachineCounter("");
      setReasonRows([emptyRejectionRow()]);
      setRejectionComment("");
      setSacrificeRows(emptySacrificeRows());
      setReworkQuantity("");
      setReworkReason("");
      setNcQuantity("");
      setIdleCode("");
      setIngotAlloy("");
      setHeatNumber("");
      setDieCoat("");
      setShotBeads("");
      setPlungerSize("");
      setPlungerStatus(PLUNGER_UNCHANGED);
      setPlungerOpening("");
      setConsumablesOpen(false);
      setFormError("");
      setOeeNumbers(EMPTY_OEE_ENTRY);
    }
    onOpenChange(nextOpen);
  };

  const handleClearDraft = () => {
    if (recordToEdit) return;
    clearProductionAddDraft(draftStorageKey);
    restoredDraftOeeKey.current = null;
    resetAddRecordForm();
    setDraftHydrated(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    const consumableFields = () => {
      const dieResult = dieCoat.trim() === "" ? null : requiredNumber("Die coat", dieCoat);
      const beadResult = shotBeads.trim() === "" ? null : requiredNumber("Shot beads", shotBeads);
      const error = dieResult?.error || beadResult?.error;
      if (error) return { error };
      const fields: Partial<ProductionRecord> = {
        heatNumber: heatNumber.trim(),
        plungerSize: plungerSize.trim(),
        plungerChanged: plungerStatus === PLUNGER_CHANGED,
      };
      if (ingotAlloy) fields.ingotAlloy = ingotAlloy;
      if (dieResult) fields.dieCoatLitres = dieResult.value;
      if (beadResult) fields.shotBeadsKg = beadResult.value;
      return { fields };
    };

    if (!canEditFields) {
      setFormError(recordToEdit ? "This role cannot edit records." : "This role cannot add records.");
      return;
    }

    const openingResult = plungerOpening.trim() === "" ? null : requiredNumber("Plunger opening balance", plungerOpening);
    if (openingResult?.error) {
      setFormError(openingResult.error);
      return;
    }

    const normalizedShift = normalizeShift(shift);
    const selectedItem = selectedSourceRow == null
      ? undefined
      : ITEM_MASTER.find((row) => row.sourceRow === selectedSourceRow);
    const resolvedItemCode = selectedItem?.itemCode ?? itemCode;
    const resolvedPartName = selectedItem?.partName ?? partName;
    const resolvedShotWeight = selectedItem?.shotWeight ?? shotWeight;
    const resolvedCastingWeight = selectedItem?.castingWeight ?? castingWeight;
    const resolvedCavity = selectedItem?.cavity ?? cavity;
    const resolvedHourlyTarget = selectedItem?.hourlyTarget ?? hourlyTarget;
    const masterComplete = resolvedShotWeight != null && resolvedCastingWeight != null && resolvedCavity != null;
    const requiredTextFields: [string, string][] = [
      ["Hours", hours],
      ["Off Shots", offShots],
      ["Production Shots", productionShots],
      ["Actual/OK shots", actualShots],
      ["Machine counter shots", machineCounter],
      ["Target", target],
      ["Rework Quantity", reworkQuantity],
      ["NC Quantity", ncQuantity],
    ];
    const missingFields = [
      !date.trim() ? "Date" : "",
      !machine.trim() ? "Machine Name" : "",
      !normalizedShift ? "Shift" : "",
      !time.trim() ? "Time / Hour Slot" : "",
      !supervisor.trim() ? "Shift Supervisor" : "",
      !operator.trim() ? "Operator" : "",
      (!itemCode.trim() || (!selectedItem && !recordToEdit)) ? "Item Code" : "",
      Number(reworkQuantity) > 0 && !reworkReason.trim() ? "Rework Reason" : "",
      ...(!masterComplete && (selectedItem || !recordToEdit)
        ? [
          resolvedShotWeight == null ? "Shot weight" : "",
          resolvedCastingWeight == null ? "Casting weight" : "",
          resolvedCavity == null ? "Cavity" : "",
        ]
        : []),
      ...requiredTextFields.filter(([, value]) => !value.trim()).map(([label]) => label),
    ].filter(Boolean);
    if (missingFields.length > 0) {
      const message = `Missing mandatory fields: ${missingFields.join(", ")}.`;
      setFormError(message);
      toast.error(message);
      return;
    }

    const hoursResult = parseHoursEntry(hours);
    const offResult = requiredNumber("Off shots", offShots);
    const productionResult = requiredNumber("Production shots", productionShots);
    const actualResult = requiredNumber("Actual/OK shots", actualShots);
    const counterResult = requiredNumber("Machine counter shots", machineCounter);
    const targetResult = requiredNumber("Target", target);
    const error = hoursResult.error || offResult.error || productionResult.error || actualResult.error || counterResult.error || targetResult.error;
    if (error) {
      setFormError(error);
      return;
    }
    if (actualResult.value > productionResult.value) {
      setFormError("Actual/OK shots cannot exceed production shots.");
      return;
    }

    const parsedReasons: RejectionEntry[] = [];
    for (const row of reasonRows) {
      if (!row.reasonCode && !row.quantity.trim()) continue;
      if (!row.reasonCode) {
        setFormError("Each rejection row needs a reason code.");
        return;
      }
      const quantity = requiredNumber("Rejection quantity", row.quantity);
      if (quantity.error) {
        setFormError(quantity.error);
        return;
      }
      parsedReasons.push({ reasonCode: row.reasonCode, quantity: quantity.value });
    }
    const reasonError = validateRejectionEntries(parsedReasons);
    if (reasonError) {
      setFormError(reasonError);
      return;
    }

    const sacrificeValues: Partial<Record<SacrificeField, number>> = {};
    for (const row of sacrificeRows) {
      if (!row.field) {
        setFormError("Each sacrifice row needs a type.");
        return;
      }
      const quantity = row.quantity.trim() === "" ? { value: 0 } : requiredNumber("Sacrifice quantity", row.quantity);
      if (quantity.error) {
        setFormError(quantity.error);
        return;
      }
      sacrificeValues[row.field] = quantity.value;
    }
    const reworkResult = requiredNumber("Rework quantity", reworkQuantity);
    const ncResult = requiredNumber("NC quantity", ncQuantity);
    const dispositionError = reworkResult.error || ncResult.error;
    if (dispositionError) {
      setFormError(dispositionError);
      return;
    }
    if (reworkResult.value > 0 && !reworkReason.trim()) {
      setFormError("Rework reason is required when rework quantity is greater than 0.");
      return;
    }

    const figures = masterComplete
      ? calculateProductionFigures({
        hourlyTarget: resolvedHourlyTarget ?? targetResult.value,
        hours: hoursResult.value,
        targetOverride: targetResult.value,
        productionShots: productionResult.value,
        actualShots: actualResult.value,
        offShots: offResult.value,
        cavity: resolvedCavity,
        shotWeight: resolvedShotWeight,
      })
      : null;
    if (figures?.quantity === 0) {
      const message = "No. of Quantity cannot be zero.";
      setFormError(message);
      toast.error(message);
      return;
    }
    const disposition = calculateDisposition({
      entries: parsedReasons,
      startupOnShot: sacrificeValues.startupOnShot ?? 0,
      blowHoleCheck: sacrificeValues.blowHoleCheck ?? 0,
      proofMachining: sacrificeValues.proofMachining ?? 0,
      concentricityCheck: sacrificeValues.concentricityCheck ?? 0,
      reworkQuantity: reworkResult.value,
      ncQuantity: ncResult.value,
      actualShots: actualResult.value,
    });
    const estimatedDowntimeMinutes = estimateDowntimeMinutes({
      hours: hoursResult.value,
      target: figures?.target ?? targetResult.value,
      productionShots: productionResult.value,
      offShots: offResult.value,
    });
    const consumables = consumableFields();
    if (consumables?.error) {
      setFormError(consumables.error);
      return;
    }
    const manualRecord = recordToEdit?.source === "manual";
    const storedRejection = rejectionFieldsForSave(
      recordToEdit ?? null,
      figures?.rejectedShots ?? roundProductionNumber(productionResult.value - actualResult.value),
    );
    const storedRejectedShots = typeof storedRejection.rejectedShots === "number"
      ? storedRejection.rejectedShots
      : recordToEdit?.rejectedShots;

    setIsSubmitting(true);
    try {
      const payload = {
        date,
        machine,
        machineId: machineIdFromName(machine),
        shift: normalizedShift,
        time,
        shiftSupervisor: supervisor.trim(),
        operator: operator.trim(),
        part: selectedItem
          ? partLabel(selectedItem)
          : (recordToEdit?.part || resolvedPartName || resolvedItemCode),
        ...(resolvedItemCode ? { itemCode: resolvedItemCode } : {}),
        ...(resolvedPartName ? { partName: resolvedPartName } : {}),
        ...(masterComplete ? {
          shotWeight: resolvedShotWeight,
          castingWeight: resolvedCastingWeight,
          cavity: resolvedCavity,
        } : {}),
        ...(resolvedHourlyTarget != null ? { hourlyTarget: resolvedHourlyTarget } : {}),
        ...(selectedItem ? { itemSourceRow: selectedItem.sourceRow } : {}),
        hours: hoursResult.value,
        hoursEntry: hoursResult.entry,
        target: figures?.target ?? targetResult.value,
        targetOverridden,
        actual: productionResult.value,
        productionShots: productionResult.value,
        goodShots: actualResult.value,
        actualShots: actualResult.value,
        offShots: offResult.value,
        machineCounterShots: counterResult.value,
        ...(typeof storedRejectedShots === "number" ? { rejectedShots: storedRejectedShots } : {}),
        ...(figures ? {
          quantity: figures.quantity,
          ...(!recordToEdit || manualRecord ? { rejectedQuantity: figures.rejectedQuantity } : {}),
          totalShotsAsPerDie: figures.totalShotsAsPerDie,
          totalShotWeight: figures.totalShotWeight,
        } : {}),
        rejectionEntries: parsedReasons,
        rejectionComment: rejectionComment.trim(),
        reasonRejectionTotal: disposition.reasonRejectionTotal,
        ...sacrificeValues,
        totalSacrifice: disposition.totalSacrifice,
        reworkQuantity: reworkResult.value,
        reworkReason: reworkReason.trim(),
        ncQuantity: ncResult.value,
        totalNC: shiftBalance.totalNC,
        actualPlusNC: shiftBalance.actualPlusNC,
        ...(openingResult ? { plungerOpeningBalance: openingResult.value } : {}),
        idleCode,
        idleReason: idleCode ? idleReason : "",
        ...(estimatedDowntimeMinutes != null ? { estimatedDowntimeMinutes } : {}),
        ...(consumables?.fields ?? {}),
      };

      const legacyCounts = operatorQaFieldsForSave(recordToEdit ?? null, storedRejection);
      if (recordToEdit) {
        await updateRecord(recordToEdit.id, { ...payload, ...legacyCounts });
        toast.success(`Production record for ${machine} (${time}) updated.`);
      } else {
        await addRecord({
          ...payload,
          operatorRejections: legacyCounts.operatorRejections ?? 0,
          qaRejections: legacyCounts.qaRejections ?? 0,
        });
        clearProductionAddDraft(draftStorageKey);
        setDraftHydrated(false);
        toast.success(`New production record added for ${machine} (${time}).`);
      }

      const oeeItemCode = resolveItemCode(resolvedItemCode || resolvedPartName);
      if (date.trim() && normalizedShift && oeeItemCode) {
        saveOeeSlice({
          id: oeeSliceKey(date, draftMachineId, normalizedShift, oeeItemCode),
          date: date.trim(),
          machineId: draftMachineId,
          shift: normalizedShift,
          itemCode: oeeItemCode,
          availableMinutes: optionalOeeNumber(oeeNumbers.availableMinutes),
          idleMinutes: optionalOeeNumber(oeeNumbers.idleMinutes),
          pdcRejections: optionalOeeNumber(oeeNumbers.pdcRejections),
          fiRejections: optionalOeeNumber(oeeNumbers.fiRejections),
          reworkNc: autoReworkNc == null ? optionalOeeNumber(oeeNumbers.reworkNc) : null,
          qcRejections: optionalOeeNumber(oeeNumbers.qcRejections),
          mcRejections: optionalOeeNumber(oeeNumbers.mcRejections),
          shortage: optionalOeeNumber(oeeNumbers.shortage),
        });
      }

      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save record.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedDate = parseDateInput(date);
  const shotsConflict =
    productionShots.trim() !== "" &&
    actualShots.trim() !== "" &&
    Number.isFinite(Number(productionShots)) &&
    Number.isFinite(Number(actualShots)) &&
    Number(actualShots) > Number(productionShots);

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-h-[92vh] w-[min(96vw,56rem)] max-w-[56rem] overflow-y-auto rounded-lg p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-left">
            <Factory className="size-5 text-primary" aria-hidden="true" />
            {recordToEdit ? "Edit Production Record" : "Add Production Record"}
          </DialogTitle>
          <DialogDescription className="text-left text-xs">
            Shot counts stay separate from part quantities.
          </DialogDescription>
          <p className="text-left text-[11px] text-muted-foreground">
            <span className="text-destructive">*</span> indicates a field you enter or select manually.
          </p>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit} className="space-y-4 pt-1">
          {(formError || shotsConflict) && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{formError || "Actual/OK shots cannot exceed production shots."}</span>
            </div>
          )}

          <fieldset disabled={!canEditFields} className="m-0 min-w-0 space-y-4 border-0 p-0">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Date <span className="text-destructive">*</span></Label>
              <Popover open={dateOpen} onOpenChange={setDateOpen} modal>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" className="h-9 w-full justify-start px-3 text-xs font-normal">
                    <CalendarIcon className="size-3.5 text-muted-foreground" />
                    {formatDisplayDate(date)}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    {...(selectedDate ? { defaultMonth: selectedDate } : {})}
                    onSelect={(next) => {
                      if (!next) return;
                      setDate(formatDateInput(next));
                      setDateOpen(false);
                    }}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-shift" className="text-xs font-semibold">Shift <span className="text-destructive">*</span></Label>
              <Select
                {...(shift ? { value: shift } : {})}
                onValueChange={(next) => {
                  const normalized = normalizeShift(next);
                  setShift(normalized);
                  if (normalized === normalizeShift(shift)) return;
                  const slots = hourSlotsForShift(normalized);
                  if (!slots.some((slot) => slot.value === time)) setTime(slots[0]?.value ?? "");
                }}
              >
                <SelectTrigger id="rec-shift" className="h-9 text-xs">
                  <SelectValue placeholder="Select shift" />
                </SelectTrigger>
                <SelectContent>
                  {(SHIFT_OPTIONS.includes(shift) ? SHIFT_OPTIONS : [shift, ...SHIFT_OPTIONS]).map((option) => (
                    <SelectItem key={option} value={option} className="text-xs">{option}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rec-machine" className="text-xs font-semibold">Machine Name <span className="text-destructive">*</span></Label>
              <Select {...(machine ? { value: machine } : {})} onValueChange={setMachine}>
                <SelectTrigger id="rec-machine" className="h-9 text-xs">
                  <SelectValue placeholder="Select machine" />
                </SelectTrigger>
                <SelectContent>
                  {demoMachines.map((m) => (
                    <SelectItem key={m.id} value={m.name} className="text-xs">
                      {m.name} ({m.tonnage}T)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-time" className="text-xs font-semibold">Time / Hour Slot <span className="text-destructive">*</span></Label>
              <Select onValueChange={(next) => { setTime(next); setHours("1"); }} {...(time ? { value: time } : {})}>
                <SelectTrigger id="rec-time" className="h-9 text-xs">
                  <SelectValue placeholder="Select hour" />
                </SelectTrigger>
                <SelectContent>
                  {timeOptions.map((slot) => (
                    <SelectItem key={slot.value} value={slot.value} className="text-xs font-mono">{slot.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">One-hour slots for the selected shift. Shift B continues through midnight.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rec-supervisor" className="text-xs font-semibold">Shift Supervisor <span className="text-destructive">*</span></Label>
              <Select {...(supervisor ? { value: supervisor } : {})} onValueChange={setSupervisor}>
                <SelectTrigger id="rec-supervisor" className="h-9 text-xs">
                  <SelectValue placeholder={supervisorOptions.length === 0 ? "No supervisor names available" : "Select supervisor"} />
                </SelectTrigger>
                <SelectContent>
                  {supervisorOptions.map((name) => (
                    <SelectItem key={name} value={name} className="text-xs">{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-operator" className="text-xs font-semibold">Operator <span className="text-destructive">*</span></Label>
              <Input
                id="rec-operator"
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
                placeholder="Operator name"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Item Code <span className="text-destructive">*</span></Label>
              <Popover
                open={itemOpen}
                onOpenChange={(nextOpen) => {
                  setItemOpen(nextOpen);
                  if (nextOpen) setItemSearch("");
                }}
                modal
              >
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" role="combobox" className="h-9 w-full justify-between px-3 text-xs font-normal">
                    <span className="truncate">{itemCode || "Search item code"}</span>
                    <ChevronsUpDown className="size-3.5 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                  <Command shouldFilter={false}>
                    <CommandInput
                      value={itemSearch}
                      onValueChange={setItemSearch}
                      placeholder="Search code or part name..."
                      className="h-9 text-xs"
                    />
                    <CommandList>
                      <CommandEmpty>No item found.</CommandEmpty>
                      <CommandGroup>
                        {matchingItems.map((item) => (
                          <CommandItem
                            key={item.sourceRow}
                            value={`${item.itemCode} ${item.partName}`}
                            onSelect={() => applyItem(item)}
                            className="text-xs"
                          >
                            <span className="font-mono">{item.itemCode || "(blank code)"}</span>
                            <span className="text-muted-foreground">{item.partName}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-part-name" className="text-xs font-semibold">Part Name</Label>
              <Input id="rec-part-name" value={partName} readOnly className="h-9 bg-muted/40 text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="rec-shot-weight" className="text-[11px] text-muted-foreground">
                Shot weight (kg)
              </Label>
              <Input id="rec-shot-weight" value={shotWeight ?? ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rec-casting-weight" className="text-[11px] text-muted-foreground">
                Casting weight (kg)
              </Label>
              <Input id="rec-casting-weight" value={castingWeight ?? ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rec-cavity" className="text-[11px] text-muted-foreground">
                Cavity
              </Label>
              <Input id="rec-cavity" value={cavity ?? ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rec-hourly" className="text-[11px] text-muted-foreground">
                Item Target
              </Label>
              <Input id="rec-hourly" value={hourlyTarget ?? ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
            </div>
          </div>
          {itemExtra && (itemExtra.customerName || itemExtra.materialNo || itemExtra.productManager || itemExtra.machineName) && (
            <p className="text-[11px] text-muted-foreground">
              {[
                itemExtra.customerName ? `Customer ${itemExtra.customerName}` : "",
                itemExtra.materialNo ? `Material no. ${itemExtra.materialNo}` : "",
                itemExtra.productManager ? `Product manager ${itemExtra.productManager}` : "",
                itemExtra.machineName ? `Machine ${itemExtra.machineName}` : "",
              ].filter(Boolean).join(" · ")}
            </p>
          )}

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wide text-foreground">Manual counts</span>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="rec-hours" className="text-[11px] font-medium text-muted-foreground">Hours <span className="text-destructive">*</span></Label>
                <Input id="rec-hours" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="08:01/09" className="h-9 text-xs tabular-nums" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rec-off" className="text-[11px] font-medium text-muted-foreground">Off Shots <span className="text-destructive">*</span></Label>
                <Input id="rec-off" type="number" min="0" step="any" value={offShots} onChange={(e) => setOffShots(e.target.value)} className="h-9 text-xs tabular-nums" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rec-production" className="text-[11px] font-medium text-muted-foreground">Production Shots <span className="text-destructive">*</span></Label>
                <Input id="rec-production" type="number" min="0" step="any" value={productionShots} onChange={(e) => setProductionShots(e.target.value)} className="h-9 text-xs tabular-nums font-semibold" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rec-actual" className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Actual/OK Shots <span className="text-destructive">*</span></Label>
                <Input id="rec-actual" type="number" min="0" step="any" value={actualShots} onChange={(e) => setActualShots(e.target.value)} className="h-9 text-xs tabular-nums font-bold text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="rec-counter" className="text-[11px] font-medium text-muted-foreground">Machine Counter Shots (Per Shift) <span className="text-destructive">*</span></Label>
                <Input id="rec-counter" type="number" min="0" step="any" value={machineCounter} onChange={(e) => setMachineCounter(e.target.value)} className="h-9 text-xs tabular-nums" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-[11px] font-medium text-muted-foreground">Shift Shortage/Excess (Per Shift)</Label>
                <Input value={shiftBalance.shortageExcess == null ? "" : formatFigure(shiftBalance.shortageExcess)} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
                <p className="text-[11px] text-muted-foreground">Positive is excess.</p>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wide text-foreground">Idle</span>
            <p className="text-[11px] text-muted-foreground">Can be negative.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Idle Code <span className="text-destructive">*</span></Label>
                <Popover open={idleCodeOpen} onOpenChange={setIdleCodeOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" role="combobox" className="h-9 w-full justify-between px-3 text-xs font-normal">
                      <span className="truncate">{idleCode ? idleOptions.find((item) => item.code === idleCode)?.code : "Select idle code"}</span>
                      <ChevronsUpDown className="size-3.5 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Search idle code or reason..." className="h-9 text-xs" />
                      <CommandList>
                        <CommandEmpty>No idle code found.</CommandEmpty>
                        <CommandGroup>
                          {idleOptions.map((item) => (
                            <CommandItem
                              key={item.code}
                              value={`${item.code} ${item.reason}`}
                              onSelect={() => {
                                setIdleCode(item.code);
                                setIdleCodeOpen(false);
                              }}
                              className="text-xs"
                            >
                              {item.code === item.reason ? item.code : `${item.code} ${item.reason}`}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rec-idle-reason" className="text-[11px] text-muted-foreground">Idle Reason</Label>
                <Input id="rec-idle-reason" value={idleReason} readOnly className="h-9 bg-muted/40 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Idle Hrs</Label>
                <Input value={downtimePreview == null ? "" : formatIdleHours(downtimePreview)} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wide text-foreground">Rejection reason</span>
            <p className="text-[11px] text-muted-foreground">Not deducted from rejected shots.</p>
            {reasonRows.length > 1 && (
              <p className="text-[11px] text-muted-foreground">This record has additional historical rejection reasons. They are preserved when saved.</p>
            )}
            {reasonRows.map((row, index) => {
              const options = row.reasonCode && !machineReasons.some((reason) => reason.code === row.reasonCode)
                ? [{ code: row.reasonCode, label: rejectionReasonLabel(row.reasonCode) }, ...machineReasons]
                : machineReasons;
              const historical = index > 0;
              return (
                <div key={row.key} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_8rem_auto]">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">{historical ? `Historical reason ${index + 1}` : <>Reason code <span className="text-destructive">*</span></>}</Label>
                    <Select
                      {...(row.reasonCode ? { value: row.reasonCode } : {})}
                      disabled={historical}
                      onValueChange={(reasonCode) => setReasonRows((rows) => rows.map((item) => item.key === row.key ? { ...item, reasonCode } : item))}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Select reason" />
                      </SelectTrigger>
                      <SelectContent>
                        {options.map((reason) => (
                          <SelectItem key={reason.code} value={reason.code} className="text-xs">{reason.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`rej-qty-${index}`} className="text-[11px] text-muted-foreground">Quantity (shots){historical ? "" : <> <span className="text-destructive">*</span></>}</Label>
                    <Input
                      id={`rej-qty-${index}`}
                      type="number"
                      min="0"
                      step="any"
                      readOnly={historical}
                      value={row.quantity}
                      onChange={(e) => setReasonRows((rows) => rows.map((item) => item.key === row.key ? { ...item, quantity: e.target.value } : item))}
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>
                </div>
              );
            })}
            <div className="space-y-1 sm:max-w-[12rem]">
              <Label className="text-[11px] text-muted-foreground">Reason total (shots)</Label>
              <Input value={formatFigure(dispositionPreview.reasonRejectionTotal)} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rec-rejection-comment" className="text-[11px] text-muted-foreground">Comment <span className="text-destructive">*</span></Label>
              <Textarea
                id="rec-rejection-comment"
                value={rejectionComment}
                onChange={(event) => setRejectionComment(event.target.value)}
                placeholder="Optional"
                className="min-h-16 text-xs"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wide text-foreground">Sacrifice</span>
            <p className="text-[11px] text-muted-foreground">Not deducted from rejected shots.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SACRIFICE_TYPES.map((type) => {
                const row = sacrificeRows.find((item) => item.field === type.field);
                if (!row) return null;
                return (
                  <div key={type.field} className="space-y-1">
                    <Label htmlFor={`sac-${type.field}`} className="text-[11px] text-muted-foreground">{type.label} <span className="text-destructive">*</span></Label>
                    <Input
                      id={`sac-${type.field}`}
                      type="number"
                      min="0"
                      step="any"
                      value={row.quantity}
                      onChange={(e) => setSacrificeRows((rows) => rows.map((item) => item.field === type.field ? { ...item, quantity: e.target.value } : item))}
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>
                );
              })}
            </div>
            <div className="space-y-1 sm:max-w-[12rem]">
              <Label className="text-[11px] text-muted-foreground">Total sacrifice (shots)</Label>
              <Input value={formatFigure(dispositionPreview.totalSacrifice)} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wide text-foreground">Rework and NC</span>
            <p className="text-[11px] text-muted-foreground">
              NC quantity is not added to Total NC.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="rec-rework-qty" className="text-[11px] text-muted-foreground">Rework Quantity <span className="text-destructive">*</span></Label>
                <Input id="rec-rework-qty" type="number" min="0" step="any" value={reworkQuantity} onChange={(e) => setReworkQuantity(e.target.value)} className="h-9 text-xs tabular-nums" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="rec-rework-reason" className="text-[11px] text-muted-foreground">Rework Reason <span className="text-destructive">*</span></Label>
                <Input id="rec-rework-reason" value={reworkReason} onChange={(e) => setReworkReason(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rec-nc" className="text-[11px] text-muted-foreground">NC Quantity <span className="text-destructive">*</span></Label>
                <Input id="rec-nc" type="number" min="0" step="any" value={ncQuantity} onChange={(e) => setNcQuantity(e.target.value)} className="h-9 text-xs tabular-nums" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Total NC (shots)</Label>
                <Input value={itemCode ? formatFigure(shiftBalance.totalNC) : ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Actual (shots)</Label>
                <Input value={itemCode ? formatFigure(shiftBalance.actualPlusNC) : ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-foreground">Calculated</span>
              {targetOverridden ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() => {
                    setTarget(hourlyTarget == null ? "" : String(hourlyTarget));
                    setTargetOverridden(false);
                  }}
                >
                  Use item target
                </Button>
              ) : (
                <span className="text-[11px] text-muted-foreground">Target is the item-code lookup</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="rec-target" className="text-[11px] font-medium text-muted-foreground">
                  Target {targetOverridden ? "(override)" : ""} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="rec-target"
                  type="number"
                  min="0"
                  step="any"
                  value={target}
                  onChange={(e) => {
                    setTargetOverridden(true);
                    setTarget(e.target.value);
                  }}
                  className="h-9 text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-muted-foreground">Calculated Rejection <span className="text-destructive">*</span></Label>
                <Input value={preview ? formatFigure(preview.rejectedShots) : ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums text-destructive" />
                <p className="text-[11px] text-muted-foreground">Production shots minus Actual/OK shots.</p>
              </div>
              {recordToEdit && recordToEdit.source !== "manual" && hasStoredRejection(recordToEdit) ? (
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium text-muted-foreground">Recorded rejections</Label>
                  <Input value={formatFigure(rejectionCount(recordToEdit))} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
                  <p className="text-[11px] text-muted-foreground">Original source value. Saving this row does not replace it.</p>
                </div>
              ) : null}
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-muted-foreground">No. of Quantity</Label>
                <Input value={preview ? formatFigure(preview.quantity) : ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-muted-foreground">No. of Rejected</Label>
                <Input value={preview ? formatFigure(preview.rejectedQuantity) : ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-muted-foreground">Total Shots as per Die</Label>
                <Input value={preview ? formatFigure(preview.totalShotsAsPerDie) : ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-muted-foreground">Total shot weight (kg)</Label>
                <Input value={preview ? formatFigure(preview.totalShotWeight) : ""} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
              </div>
            </div>
          </div>
          </fieldset>

          <Collapsible open={consumablesOpen} onOpenChange={setConsumablesOpen} className="rounded-lg border border-border bg-muted/30 p-3.5">
            <CollapsibleTrigger type="button" className="flex w-full items-center justify-between gap-2 text-left">
              <span className="text-xs font-bold uppercase tracking-wide text-foreground">
                Consumable usage <DemoMark show />
              </span>
              <ChevronsUpDown className="size-3.5 text-muted-foreground" />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pt-3">
              <fieldset disabled={!canEditFields} className="m-0 min-w-0 space-y-3 border-0 p-0">
                <p className="text-[11px] text-muted-foreground">
                  A later opening does not change earlier rows. Changed does not reset the total.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Ingot Used (Alloy) <span className="text-destructive">*</span></Label>
                    <Select {...(ingotAlloy ? { value: ingotAlloy } : {})} onValueChange={setIngotAlloy}>
                      <SelectTrigger id="rec-alloy" className="h-9 text-xs">
                        <SelectValue placeholder="Select alloy" />
                      </SelectTrigger>
                      <SelectContent>
                        {(ingotAlloy && !DEMO_INGOT_ALLOYS.some((alloy) => alloy.code === ingotAlloy)
                          ? [{ code: ingotAlloy, label: ingotAlloy }, ...DEMO_INGOT_ALLOYS]
                          : DEMO_INGOT_ALLOYS
                        ).map((alloy) => (
                          <SelectItem key={alloy.code} value={alloy.code} className="text-xs">{alloy.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rec-heat" className="text-[11px] text-muted-foreground">Heat Number <span className="text-destructive">*</span></Label>
                    <Input id="rec-heat" value={heatNumber} onChange={(e) => setHeatNumber(e.target.value)} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rec-die-coat" className="text-[11px] text-muted-foreground">Die Coat (litres) <span className="text-destructive">*</span></Label>
                    <Input id="rec-die-coat" type="number" min="0" step="any" value={dieCoat} onChange={(e) => setDieCoat(e.target.value)} className="h-9 text-xs tabular-nums" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rec-beads" className="text-[11px] text-muted-foreground">Shot Beads (kg) <span className="text-destructive">*</span></Label>
                    <Input id="rec-beads" type="number" min="0" step="any" value={shotBeads} onChange={(e) => setShotBeads(e.target.value)} className="h-9 text-xs tabular-nums" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rec-plunger-size" className="text-[11px] text-muted-foreground">Plunger Size <span className="text-destructive">*</span></Label>
                    <Input id="rec-plunger-size" value={plungerSize} onChange={(e) => setPlungerSize(e.target.value)} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Plunger Changed Status <span className="text-destructive">*</span></Label>
                    <Select value={plungerStatus} onValueChange={setPlungerStatus}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={PLUNGER_UNCHANGED} className="text-xs">Not changed</SelectItem>
                        <SelectItem value={PLUNGER_CHANGED} className="text-xs">Changed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rec-plunger-opening" className="text-[11px] text-muted-foreground">Plunger opening balance <span className="text-destructive">*</span></Label>
                    <Input
                      id="rec-plunger-opening"
                      type="number"
                      min="0"
                      step="any"
                      value={plungerOpening}
                      onChange={(e) => setPlungerOpening(e.target.value)}
                      placeholder={latestPlungerOpening(records, draftMachineId) == null ? "0" : String(latestPlungerOpening(records, draftMachineId))}
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Plunger life (shots)</Label>
                    <Input value={formatFigure(shiftBalance.plungerLife)} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
                  </div>
                  {typeof recordToEdit?.historicalPlungerLife === "number" && (
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Historical plunger life</Label>
                      <Input value={formatFigure(recordToEdit.historicalPlungerLife)} readOnly className="h-9 bg-muted/40 text-xs tabular-nums" />
                      <p className="text-[11px] text-muted-foreground">Imported workbook value. It is not added to the calculated life.</p>
                    </div>
                  )}
                </div>
              </fieldset>
            </CollapsibleContent>
          </Collapsible>

          <DialogFooter className="gap-2 pt-2">
            {!recordToEdit && (
              <Button type="button" variant="ghost" size="sm" onClick={handleClearDraft} disabled={isSubmitting}>
                Clear Draft
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => handleDialogOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting || !canEditFields || shotsConflict}>
              {isSubmitting ? "Saving…" : recordToEdit ? "Update Record" : "+ Save Record"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
