import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Award,
  Boxes,
  CheckCircle2,
  ClockAlert,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";

import { useProductionData } from "@/context/production-data-context";
import {
  calculateMachineMetrics,
  formatIdleHours,
  productionRecordExportRows,
  rejectionCount,
  shiftItemGroupKey,
  shiftItemTotals,
  summedShiftShortage,
  type MachineSummary,
} from "@/lib/production-data";
import { totalActualOverTotalPlan } from "@/lib/operator-performance";
import {
  DataTable,
  FilterBar,
  MetricCard,
  PageHeading,
  downloadCsv,
  formatDate,
  formatNumber,
  formatPercent,
  statusBadge,
} from "@/components/dashboard/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/reports")({
  component: ReportsPage,
});

function ReportsPage() {
  const { filteredRecords, records, filteredDowntime, machines } = useProductionData();
  const [activeTab, setActiveTab] = useState("daily");

  // 1. Daily Production Summary Data
  const dailySummaryData = useMemo(() => {
    const map = new Map<string, {
      date: string;
      shifts: Set<string>;
      target: number;
      actual: number;
      goodShots: number;
      goodBase: number;
      offShots: number;
      rejections: number;
      estimatedDowntime: number;
    }>();

    filteredRecords.forEach((r) => {
      const key = `${r.date}|${r.shift}`;
      const existing = map.get(key) || {
        date: r.date,
        shifts: new Set(),
        target: 0,
        actual: 0,
        goodShots: 0,
        goodBase: 0,
        offShots: 0,
        rejections: 0,
        estimatedDowntime: 0,
      };
      existing.shifts.add(r.shift);
      existing.target += r.target;
      existing.actual += r.actual;
      if (typeof r.goodShots === "number") {
        existing.goodShots += r.goodShots;
        existing.goodBase += r.actual;
      }
      existing.offShots += typeof r.offShots === "number" ? r.offShots : 0;
      existing.rejections += rejectionCount(r);
      existing.estimatedDowntime += typeof r.estimatedDowntimeMinutes === "number" ? r.estimatedDowntimeMinutes : 0;
      map.set(key, existing);
    });

    return Array.from(map.values()).map((d) => {
      const dayRecords = filteredRecords.filter((record) => record.date === d.date && d.shifts.has(record.shift));
      return {
        id: `${d.date}|${Array.from(d.shifts).join("|")}`,
        date: d.date,
        shifts: Array.from(d.shifts).join(", "),
        target: d.target,
        actual: d.actual,
        goodShots: d.goodShots,
        offShots: d.offShots,
        rejections: d.rejections,
        estimatedDowntime: Number(d.estimatedDowntime.toFixed(3)),
        shiftShortage: summedShiftShortage(dayRecords, records),
        achievement: d.target > 0 ? Number(((d.actual / d.target) * 100).toFixed(1)) : 0,
        yieldRate: d.goodBase > 0 ? Number(((d.goodShots / d.goodBase) * 100).toFixed(1)) : 0,
      };
    }).sort((a, b) => b.date.localeCompare(a.date) || a.shifts.localeCompare(b.shifts));
  }, [filteredRecords, records]);

  // 2. Machine Performance Summary Data
  const machineSummaryData = useMemo(() => {
    return machines.map((m) => {
      const metrics = calculateMachineMetrics(m, filteredRecords, filteredDowntime);

      return {
        id: m.id,
        machine: m.name,
        tonnage: `${m.tonnage}T`,
        status: m.status,
        target: metrics.target,
        actual: metrics.actual,
        goodShots: metrics.goodShots,
        rejections: metrics.rejections,
        estimatedDowntime: metrics.estimatedDowntimeMinutes,
        offShots: metrics.offShots,
        shiftShortage: summedShiftShortage(filteredRecords.filter((record) => record.machineId === m.id), records),
        achievement: metrics.achievementPct,
      };
    });
  }, [filteredRecords, records, filteredDowntime, machines]);

  // 5. Quality Report Data
  const qualityReportData = useMemo(() => {
    const itemTotals = new Map(shiftItemTotals(filteredRecords).map((row) => [shiftItemGroupKey(row), row]));
    return filteredRecords.map((r) => {
      const group = itemTotals.get(shiftItemGroupKey(r));
      const totalRej = group?.totalRejections ?? rejectionCount(r);
      const rejRate = group?.rejectionPct;
      return {
        id: r.id,
        date: r.date,
        shift: r.shift,
        machine: r.machine,
        part: r.part,
        totalProduction: r.actual,
        goodShots: r.goodShots,
        offShots: typeof r.offShots === "number" ? r.offShots : "",
        operatorRejections: r.operatorRejections,
        qaRejections: r.qaRejections,
        totalRejections: totalRej,
        rejectionRate: rejRate == null ? "" : `${rejRate}%`,
        reasonRows: (r.rejectionEntries ?? []).map((entry) => `${entry.reasonCode}:${entry.quantity}`).join("; "),
        rejectionComment: r.rejectionComment ?? "",
        reasonTotal: r.reasonRejectionTotal ?? "",
        totalSacrifice: r.totalSacrifice ?? "",
        reworkQuantity: r.reworkQuantity ?? "",
        reworkReason: r.reworkReason ?? "",
        ncQuantity: r.ncQuantity ?? "",
        totalNC: group?.totalNC ?? "",
        actualPlusNC: group?.actualPlusNC ?? "",
      };
    });
  }, [filteredRecords]);

  // 6. Operator Performance Report Data
  const operatorReportData = useMemo(() => {
    const map = new Map<string, {
      name: string;
      machine: Set<string>;
      shift: Set<string>;
      target: number;
      actual: number;
      offShots: number;
      rejections: number;
    }>();

    filteredRecords.forEach((r) => {
      const op = r.operator || "Operator";
      const existing = map.get(op) || {
        name: op,
        machine: new Set(),
        shift: new Set(),
        target: 0,
        actual: 0,
        offShots: 0,
        rejections: 0,
      };
      existing.machine.add(r.machine);
      existing.shift.add(r.shift);
      existing.target += r.target;
      existing.actual += r.actual;
      existing.offShots += typeof r.offShots === "number" ? r.offShots : 0;
      existing.rejections += rejectionCount(r);
      map.set(op, existing);
    });

    return Array.from(map.values()).map((o) => ({
      id: o.name,
      operator: o.name,
      machines: Array.from(o.machine).join(", "),
      shifts: Array.from(o.shift).join(", "),
      target: o.target,
      actual: o.actual,
      offShots: o.offShots,
      achievement: (() => {
        const performance = totalActualOverTotalPlan(o.target, o.actual);
        return performance == null ? "—" : `${(performance * 100).toFixed(1)}%`;
      })(),
      rejections: o.rejections,
      rejectionRate: o.actual > 0 ? `${((o.rejections / o.actual) * 100).toFixed(1)}%` : "0%",
    }));
  }, [filteredRecords]);

  // Generic CSV exporter
  const exportCurrentReport = (tab: string) => {
    const timestamp = Date.now();
    if (tab === "daily") {
      downloadCsv(dailySummaryData.map((d) => ({
        "Date": d.date,
        "Shifts": d.shifts,
        "Target (shots)": d.target,
        "Production (shots)": d.actual,
        "Actual/OK shots": d.goodShots,
        "Off shots": d.offShots,
        "Rejected shots": d.rejections,
        "Idle Hrs": formatIdleHours(d.estimatedDowntime),
        "Shift shortage/excess (once per shift)": d.shiftShortage ?? "",
        "Achievement %": `${d.achievement}%`,
        "Yield Rate %": `${d.yieldRate}%`,
      })), `hpdc-daily-production-summary-${timestamp}.csv`);
    } else if (tab === "machine") {
      downloadCsv(machineSummaryData.map((m) => ({
        "Machine": m.machine,
        "Tonnage": m.tonnage,
        "Status": m.status,
        "Target (shots)": m.target,
        "Production (shots)": m.actual,
        "Actual/OK shots": m.goodShots,
        "Off shots": m.offShots,
        "Rejections (shots)": m.rejections,
        "Idle Hrs": formatIdleHours(m.estimatedDowntime),
        "Shift shortage/excess (once per shift)": m.shiftShortage ?? "",
        "Achievement %": `${m.achievement}%`,
      })), `hpdc-machine-performance-summary-${timestamp}.csv`);
    } else if (tab === "quality") {
      downloadCsv(qualityReportData.map((q) => ({
        "Date": q.date,
        "Shift": q.shift,
        "Machine": q.machine,
        "Part": q.part,
        "Total Shots": q.totalProduction,
        "Actual/OK shots": q.goodShots,
        "Operator Rejections": q.operatorRejections,
        "QA Rejections": q.qaRejections,
        "Off shots": q.offShots,
        "Total Rejections (shots)": q.totalRejections,
        "Rejection Rate %": q.rejectionRate,
        "Reason rows": q.reasonRows,
        "Rejection comment": q.rejectionComment,
        "Reason total (shots)": q.reasonTotal,
        "Total sacrifice (shots)": q.totalSacrifice,
        "Rework quantity (shots)": q.reworkQuantity,
        "Rework reason": q.reworkReason,
        "NC quantity (shots)": q.ncQuantity,
        "Total NC (shots)": q.totalNC,
        "Actual + NC (shots)": q.actualPlusNC,
      })), `hpdc-quality-report-${timestamp}.csv`);
    } else if (tab === "operators") {
      downloadCsv(operatorReportData.map((op) => ({
        "Operator": op.operator,
        "Machines": op.machines,
        "Shifts": op.shifts,
        "Target (shots)": op.target,
        "Production (shots)": op.actual,
        "Off shots": op.offShots,
        "Performance (production / target) %": op.achievement,
        "Rejections (shots)": op.rejections,
        "Rejection rate": op.rejectionRate,
      })), `hpdc-operator-performance-report-${timestamp}.csv`);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Manufacturing Reports & Audit"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => downloadCsv(productionRecordExportRows(filteredRecords), `hpdc-production-records-${Date.now()}.csv`)}
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs"
            >
              <Download className="size-3.5" /> Export production records
            </Button>
            <Button onClick={() => exportCurrentReport(activeTab)} size="sm" variant="default" className="gap-1.5 text-xs">
              <Download className="size-3.5" /> Export Selected Report CSV
            </Button>
          </div>
        }
      />

      <FilterBar />

      {/* Report tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto p-1 bg-muted">
          <TabsTrigger value="daily" className="text-xs py-2">Daily Summary</TabsTrigger>
          <TabsTrigger value="machine" className="text-xs py-2">Machine Summary</TabsTrigger>
          <TabsTrigger value="quality" className="text-xs py-2">Quality Report</TabsTrigger>
          <TabsTrigger value="operators" className="text-xs py-2">Operator Report</TabsTrigger>
        </TabsList>

        {/* 1. Daily Production Summary Tab */}
        <TabsContent value="daily" className="space-y-4">
          <Card className="border-border shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">Daily Production Summary</CardTitle>
                <p className="text-xs text-muted-foreground">Shift shortage is counted once per date, shift, and machine.</p>
              </div>
              <Button onClick={() => exportCurrentReport("daily")} variant="outline" size="sm" className="gap-1.5 text-xs">
                <Download className="size-3.5" /> Export CSV
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs">Date</TableHead>
                    <TableHead className="text-xs">Active Shifts</TableHead>
                    <TableHead className="text-xs text-right">Target (shots)</TableHead>
                    <TableHead className="text-xs text-right">Production (shots)</TableHead>
                    <TableHead className="text-xs text-right">Actual/OK shots</TableHead>
                    <TableHead className="text-xs text-right">Off shots</TableHead>
                    <TableHead className="text-xs text-right">Rejected shots</TableHead>
                    <TableHead className="text-xs text-right">Idle Hrs</TableHead>
                    <TableHead className="text-xs text-right">Shift ±</TableHead>
                    <TableHead className="text-xs text-right">Achievement %</TableHead>
                    <TableHead className="text-xs text-right">Yield Rate %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dailySummaryData.map((d) => (
                    <TableRow key={d.date}>
                      <TableCell className="font-semibold text-xs">{formatDate(d.date)}</TableCell>
                      <TableCell className="text-xs">{d.shifts}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-muted-foreground">{formatNumber(d.target)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-bold">{formatNumber(d.actual)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-emerald-600 font-semibold">{formatNumber(d.goodShots)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{formatNumber(d.offShots)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-destructive">{d.rejections}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{formatIdleHours(d.estimatedDowntime)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{d.shiftShortage == null ? "—" : formatNumber(d.shiftShortage)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-bold text-primary">{d.achievement}%</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-muted-foreground">{d.yieldRate}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Machine Performance Summary Tab */}
        <TabsContent value="machine" className="space-y-4">
          <Card className="border-border shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">Machine Performance Summary</CardTitle>
              </div>
              <Button onClick={() => exportCurrentReport("machine")} variant="outline" size="sm" className="gap-1.5 text-xs">
                <Download className="size-3.5" /> Export CSV
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs">Machine</TableHead>
                    <TableHead className="text-xs">Tonnage</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs text-right">Target (shots)</TableHead>
                    <TableHead className="text-xs text-right">Production (shots)</TableHead>
                    <TableHead className="text-xs text-right">Actual/OK shots</TableHead>
                    <TableHead className="text-xs text-right">Idle Hrs</TableHead>
                    <TableHead className="text-xs text-right">Achievement %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {machineSummaryData.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-semibold text-xs">{m.machine}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{m.tonnage}</TableCell>
                      <TableCell>{statusBadge(m.status)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-muted-foreground">{formatNumber(m.target)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-bold">{formatNumber(m.actual)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-emerald-600 font-semibold">{formatNumber(m.goodShots)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{formatIdleHours(m.estimatedDowntime)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-bold text-primary">{m.achievement}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Quality Report Tab */}
        <TabsContent value="quality" className="space-y-4">
          <Card className="border-border shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">Quality & Rejection Scrap Report</CardTitle>
              </div>
              <Button onClick={() => exportCurrentReport("quality")} variant="outline" size="sm" className="gap-1.5 text-xs">
                <Download className="size-3.5" /> Export CSV
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs">Time & Shift</TableHead>
                    <TableHead className="text-xs">Machine</TableHead>
                    <TableHead className="text-xs">Part Code</TableHead>
                    <TableHead className="text-xs text-right">Actual</TableHead>
                    <TableHead className="text-xs text-right">Actual/OK shots</TableHead>
                    <TableHead className="text-xs text-right">Operator Scrap</TableHead>
                    <TableHead className="text-xs text-right">QA Scrap</TableHead>
                    <TableHead className="text-xs text-right">Rejection Rate %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {qualityReportData.map((q) => (
                    <TableRow key={q.id}>
                      <TableCell className="text-xs font-mono">{q.date} {q.shift}</TableCell>
                      <TableCell className="text-xs font-semibold">{q.machine}</TableCell>
                      <TableCell className="text-xs font-mono">{q.part}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">{formatNumber(q.totalProduction)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-emerald-600 font-semibold">{formatNumber(q.goodShots)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-amber-600">{q.operatorRejections}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-destructive">{q.qaRejections}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-bold">{q.rejectionRate}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. Operator Performance Report Tab */}
        <TabsContent value="operators" className="space-y-4">
          <Card className="border-border shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">Operator Performance & Attainment Report</CardTitle>
              </div>
              <Button onClick={() => exportCurrentReport("operators")} variant="outline" size="sm" className="gap-1.5 text-xs">
                <Download className="size-3.5" /> Export CSV
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs">Operator Name</TableHead>
                    <TableHead className="text-xs">Assigned Machine</TableHead>
                    <TableHead className="text-xs">Shift</TableHead>
                    <TableHead className="text-xs text-right">Target</TableHead>
                    <TableHead className="text-xs text-right">Actual Production</TableHead>
                    <TableHead className="text-xs text-right">Performance (production / target)</TableHead>
                    <TableHead className="text-xs text-right">Rejections (shots)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {operatorReportData.map((op) => (
                    <TableRow key={op.id}>
                      <TableCell className="text-xs font-semibold">{op.operator}</TableCell>
                      <TableCell className="text-xs">{op.machines}</TableCell>
                      <TableCell className="text-xs">{op.shifts}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-muted-foreground">{formatNumber(op.target)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-bold">{formatNumber(op.actual)}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-bold text-primary">{op.achievement}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-destructive font-medium">{op.rejections} shots</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
