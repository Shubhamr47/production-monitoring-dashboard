import { useMemo, useState } from "react";

import { useProductionData } from "@/context/production-data-context";
import { changeoverItemName, DIE_CHANGEOVER_120T, isChangeoverEntry } from "@/lib/october-changeover";
import { DEMO_IDLE_CODES, idleReasonForCode } from "@/lib/idle-codes";
import { HISTORICAL_120T_OEE_SOURCE, historical120TOeePercent } from "@/lib/oee";
import {
  aggregateFilteredOee,
  filteredOeePercent,
  oeeSliceKey,
  productionFactsForSlice,
  resolveItemCode,
  describeFilteredOee,
  type OeeSliceInput,
} from "@/lib/oee-slices";
import { demoMachines, normalizeShift } from "@/lib/production-data";
import { useWorkbookEntries } from "@/lib/workbook-entry-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function minuteCell(value: number | null): string {
  return value == null ? "" : String(value);
}

function optionalNumber(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) return undefined;
  return value;
}

const SLICE_NUMBER_FIELDS = [
  ["availableMinutes", "Available minutes", "oee-slice-available"],
  ["idleMinutes", "Measured idle minutes", "oee-slice-idle"],
  ["pdcRejections", "Rejection at PDC", "oee-slice-pdc"],
  ["fiRejections", "Rejection at FI", "oee-slice-fi"],
  ["reworkNc", "Rework / NC (shots)", "oee-slice-rework"],
  ["qcRejections", "Rejection at QC", "oee-slice-qc"],
  ["mcRejections", "Rejection at MC", "oee-slice-mc"],
  ["shortage", "OEE shortage", "oee-slice-shortage"],
] as const;

export function HistoricalOeeReadout() {
  return (
    <section className="space-y-1 rounded-lg border border-border p-4">
      <h3 className="text-sm font-semibold">Historical 120T workbook total</h3>
      <p className="text-2xl font-bold tabular-nums">{historical120TOeePercent()}</p>
      <p className="text-xs text-muted-foreground">{HISTORICAL_120T_OEE_SOURCE}</p>
    </section>
  );
}

export function OeeSlicePanel({ machineId, machineName }: { machineId: string; machineName: string }) {
  const { records, filteredRecords } = useProductionData();
  const { slices, dieIdle, saveOeeSlice, removeOeeSlice } = useWorkbookEntries();
  const [date, setDate] = useState("");
  const [shift, setShift] = useState("Shift A");
  const [itemCode, setItemCode] = useState("");
  const [numbers, setNumbers] = useState<Record<(typeof SLICE_NUMBER_FIELDS)[number][0], string>>({
    availableMinutes: "",
    idleMinutes: "",
    pdcRejections: "",
    fiRejections: "",
    reworkNc: "",
    qcRejections: "",
    mcRejections: "",
    shortage: "",
  });
  const [error, setError] = useState("");

  const shiftOptions = useMemo(() => {
    const values = new Set(["Shift A", "Shift B"]);
    records.forEach((record) => {
      if (record.machineId === machineId && record.shift.trim()) values.add(normalizeShift(record.shift));
    });
    return Array.from(values);
  }, [records, machineId]);

  const facts = useMemo(
    () => productionFactsForSlice(records, machineId, date, shift, itemCode),
    [records, machineId, date, shift, itemCode],
  );
  const filtered = useMemo(
    () => aggregateFilteredOee(filteredRecords.filter((record) => record.machineId === machineId), slices, dieIdle),
    [filteredRecords, machineId, slices, dieIdle],
  );
  const machineSlices = slices.filter((slice) => slice.machineId === machineId.toLowerCase());

  const loadSlice = (slice: OeeSliceInput) => {
    setDate(slice.date);
    setShift(normalizeShift(slice.shift));
    setItemCode(slice.itemCode);
    setNumbers({
      availableMinutes: slice.availableMinutes == null ? "" : String(slice.availableMinutes),
      idleMinutes: slice.idleMinutes == null ? "" : String(slice.idleMinutes),
      pdcRejections: slice.pdcRejections == null ? "" : String(slice.pdcRejections),
      fiRejections: slice.fiRejections == null ? "" : String(slice.fiRejections),
      reworkNc: slice.reworkNc == null ? "" : String(slice.reworkNc),
      qcRejections: slice.qcRejections == null ? "" : String(slice.qcRejections),
      mcRejections: slice.mcRejections == null ? "" : String(slice.mcRejections),
      shortage: slice.shortage == null ? "" : String(slice.shortage),
    });
    setError("");
  };

  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div>
        <h3 className="text-sm font-semibold">OEE entry for {machineName}</h3>
        <p className="text-xs text-muted-foreground">One entry per date, shift, and item. Blank fields stay missing.</p>
      </div>
      <p id="filtered-oee-machine" className="text-xs">
        Current filters: <span className="font-semibold tabular-nums">{filteredOeePercent(filtered)}</span>
      </p>
      <p className="text-xs text-muted-foreground">{describeFilteredOee(filtered)}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="oee-slice-date" className="text-[11px] text-muted-foreground">Date</Label>
          <Input id="oee-slice-date" value={date} onChange={(event) => setDate(event.target.value)} className="h-9 text-xs" placeholder="2026-10-01" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="oee-slice-shift" className="text-[11px] text-muted-foreground">Shift</Label>
          <select
            id="oee-slice-shift"
            value={shift}
            onChange={(event) => setShift(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
          >
            {shiftOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="oee-slice-item" className="text-[11px] text-muted-foreground">Item code</Label>
          <Input id="oee-slice-item" value={itemCode} onChange={(event) => setItemCode(event.target.value)} className="h-9 text-xs" />
        </div>
      </div>
      <p id="oee-slice-retrieved" className="text-xs text-muted-foreground">
        {itemCode.trim()
          ? facts.recordCount === 0
            ? "No production records for this date, machine, shift, and item code."
            : `Production shots ${facts.productionShots}. Hourly target ${facts.targetConflict ? "differs across these records" : facts.hourlyTarget ?? "missing"}.`
          : "Enter the item code to retrieve production shots and the hourly target."}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SLICE_NUMBER_FIELDS.map(([key, label, id]) => (
          <div key={key} className="space-y-1">
            <Label htmlFor={id} className="text-[11px] text-muted-foreground">{label}</Label>
            <Input
              id={id}
              value={numbers[key]}
              onChange={(event) => setNumbers((current) => ({ ...current, [key]: event.target.value }))}
              className="h-9 text-xs tabular-nums"
            />
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Rework / NC uses matching production records’ Total NC (the sum of rework quantity in shots); NC quantity is excluded by the existing Total NC rule. Enter available and measured idle minutes, plus each remaining rejection category. Blank categories stay missing; enter 0 only when confirmed zero.
      </p>
      <p className="text-[11px] text-muted-foreground">
        Entered idle replaces die-wise minutes. Enter zero when the quantity is zero.
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <Button
        id="oee-slice-save"
        type="button"
        size="sm"
        onClick={() => {
          const resolvedItem = resolveItemCode(itemCode);
          if (!date.trim() || !shift.trim() || !resolvedItem) {
            setError("Date, shift, and item code are required.");
            return;
          }
          const parsed = {
            availableMinutes: optionalNumber(numbers.availableMinutes),
            idleMinutes: optionalNumber(numbers.idleMinutes),
            pdcRejections: optionalNumber(numbers.pdcRejections),
            fiRejections: optionalNumber(numbers.fiRejections),
            reworkNc: optionalNumber(numbers.reworkNc),
            qcRejections: optionalNumber(numbers.qcRejections),
            mcRejections: optionalNumber(numbers.mcRejections),
            shortage: optionalNumber(numbers.shortage),
          };
          if (Object.values(parsed).some((value) => value === undefined)) {
            setError("Enter a number that is zero or greater, or leave the field blank.");
            return;
          }
          const saved: OeeSliceInput = {
            id: oeeSliceKey(date, machineId, shift, resolvedItem),
            date: date.trim(),
            machineId,
            shift: normalizeShift(shift),
            itemCode: resolvedItem,
            availableMinutes: parsed.availableMinutes ?? null,
            idleMinutes: parsed.idleMinutes ?? null,
            pdcRejections: parsed.pdcRejections ?? null,
            fiRejections: parsed.fiRejections ?? null,
            reworkNc: parsed.reworkNc ?? null,
            qcRejections: parsed.qcRejections ?? null,
            mcRejections: parsed.mcRejections ?? null,
            shortage: parsed.shortage ?? null,
          };
          saveOeeSlice(saved);
          setError("");
        }}
      >
        Save OEE entry
      </Button>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">Date</TableHead>
            <TableHead className="text-xs">Shift</TableHead>
            <TableHead className="text-xs">Item</TableHead>
            <TableHead className="text-xs text-right">Available</TableHead>
            <TableHead className="text-xs text-right">Idle</TableHead>
            <TableHead className="text-xs" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {machineSlices.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="text-xs text-muted-foreground">No OEE entries for this machine.</TableCell>
            </TableRow>
          )}
          {machineSlices.map((slice) => (
            <TableRow key={slice.id}>
              <TableCell className="text-xs">{slice.date}</TableCell>
              <TableCell className="text-xs">{slice.shift}</TableCell>
              <TableCell className="text-xs">{slice.itemCode}</TableCell>
              <TableCell className="text-right text-xs tabular-nums">{slice.availableMinutes ?? ""}</TableCell>
              <TableCell className="text-right text-xs tabular-nums">{slice.idleMinutes ?? ""}</TableCell>
              <TableCell className="text-right">
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => loadSlice(slice)}>Edit</Button>
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => removeOeeSlice(slice.id)}>Remove</Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

export function ChangeoverLog() {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">120T die changeover</h3>
      <p className="text-xs text-muted-foreground">
        October 2026 changeover list for 120T. Blank cells stay blank.
      </p>
      <div className="max-h-72 overflow-auto rounded-md border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Sl</TableHead>
              <TableHead className="text-xs">Date</TableHead>
              <TableHead className="text-xs">Supervisor</TableHead>
              <TableHead className="text-xs">Shift</TableHead>
              <TableHead className="text-xs">Item</TableHead>
              <TableHead className="text-xs">Item name</TableHead>
              <TableHead className="text-xs text-right">Die loading</TableHead>
              <TableHead className="text-xs text-right">Preheating</TableHead>
              <TableHead className="text-xs text-right">Sprayer setup</TableHead>
              <TableHead className="text-xs text-right">Startup</TableHead>
              <TableHead className="text-xs text-right">Time taken</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {DIE_CHANGEOVER_120T.filter(isChangeoverEntry).map((row) => (
              <TableRow key={`${row.serial ?? "blank"}-${row.date}-${row.itemCode}-${row.timeTakenMinutes ?? ""}`}>
                <TableCell className="text-xs">{row.serial ?? ""}</TableCell>
                <TableCell className="text-xs">{row.date}</TableCell>
                <TableCell className="text-xs">{row.supervisor}</TableCell>
                <TableCell className="text-xs">{row.shift}</TableCell>
                <TableCell className="text-xs">{row.itemCode}</TableCell>
                <TableCell className="text-xs">{changeoverItemName(row.itemName)}</TableCell>
                <TableCell className="text-right text-xs tabular-nums">{minuteCell(row.dieLoadingMinutes)}</TableCell>
                <TableCell className="text-right text-xs tabular-nums">{minuteCell(row.preheatingMinutes)}</TableCell>
                <TableCell className="text-right text-xs tabular-nums">{minuteCell(row.autoSprayerSetupMinutes)}</TableCell>
                <TableCell className="text-right text-xs tabular-nums">{minuteCell(row.startupMinutes)}</TableCell>
                <TableCell className="text-right text-xs tabular-nums">{minuteCell(row.timeTakenMinutes)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

export function DieIdlePanel() {
  const { dieIdle, addDieIdleEntry, removeDieIdleEntry } = useWorkbookEntries();
  const [date, setDate] = useState("");
  const [machineId, setMachineId] = useState("120t");
  const [shift, setShift] = useState("Shift A");
  const [itemCode, setItemCode] = useState("");
  const [idleCode, setIdleCode] = useState("");
  const [idleSelectKey, setIdleSelectKey] = useState(0);
  const [minutes, setMinutes] = useState("");
  const [error, setError] = useState("");

  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div>
        <h3 className="text-sm font-semibold">Die-wise idle minutes</h3>
        <p className="text-xs text-muted-foreground">
          Used when measured idle is blank.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="die-idle-date" className="text-[11px] text-muted-foreground">Date</Label>
          <Input id="die-idle-date" value={date} onChange={(event) => setDate(event.target.value)} className="h-9 text-xs" placeholder="2026-10-01" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="die-idle-machine" className="text-[11px] text-muted-foreground">Machine</Label>
          <select
            id="die-idle-machine"
            value={machineId}
            onChange={(event) => setMachineId(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
          >
            {demoMachines.map((machine) => <option key={machine.id} value={machine.id}>{machine.name}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="die-idle-shift" className="text-[11px] text-muted-foreground">Shift</Label>
          <select
            id="die-idle-shift"
            value={shift}
            onChange={(event) => setShift(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
          >
            <option value="Shift A">Shift A</option>
            <option value="Shift B">Shift B</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="die-idle-item" className="text-[11px] text-muted-foreground">Item code</Label>
          <Input id="die-idle-item" value={itemCode} onChange={(event) => setItemCode(event.target.value)} className="h-9 text-xs" />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] text-muted-foreground">Idle code</Label>
          <Select key={idleSelectKey} {...(idleCode ? { value: idleCode } : {})} onValueChange={setIdleCode}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Select idle code" />
            </SelectTrigger>
            <SelectContent>
              {DEMO_IDLE_CODES.map((code) => (
                <SelectItem key={code.code} value={code.code} className="text-xs">{code.code} · {code.reason}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="die-idle-minutes" className="text-[11px] text-muted-foreground">Minutes</Label>
          <Input id="die-idle-minutes" value={minutes} onChange={(event) => setMinutes(event.target.value)} className="h-9 text-xs tabular-nums" />
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={() => {
          const text = minutes.trim();
          const value = Number(text);
          if (!text || !Number.isFinite(value)) {
            setError("Minutes are required.");
            return;
          }
          const message = addDieIdleEntry({ date, machineId, shift, itemCode: resolveItemCode(itemCode), idleCode, minutes: value });
          if (message) {
            setError(message);
            return;
          }
          setError("");
          setItemCode("");
          setIdleCode("");
          setIdleSelectKey((key) => key + 1);
          setMinutes("");
        }}
      >
        Add idle minutes
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">Date</TableHead>
            <TableHead className="text-xs">Machine</TableHead>
            <TableHead className="text-xs">Shift</TableHead>
            <TableHead className="text-xs">Item</TableHead>
            <TableHead className="text-xs">Idle code</TableHead>
            <TableHead className="text-xs text-right">Minutes</TableHead>
            <TableHead className="text-xs" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {dieIdle.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-xs text-muted-foreground">No die-wise idle minutes entered.</TableCell>
            </TableRow>
          )}
          {dieIdle.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className="text-xs">{entry.date}</TableCell>
              <TableCell className="text-xs">{demoMachines.find((machine) => machine.id === entry.machineId)?.name ?? entry.machineId}</TableCell>
              <TableCell className="text-xs">{entry.shift}</TableCell>
              <TableCell className="text-xs">{entry.itemCode}</TableCell>
              <TableCell className="text-xs">{entry.idleCode} · {idleReasonForCode(entry.idleCode)}</TableCell>
              <TableCell className="text-right text-xs tabular-nums">{entry.minutes}</TableCell>
              <TableCell className="text-right">
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => removeDieIdleEntry(entry.id)}>
                  Remove
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
