import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertOctagon,
  Boxes,
  CheckCircle,
  CheckCircle2,
  Download,
  Percent,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  UserX,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

import { useProductionData } from "@/context/production-data-context";
import {
  DataTable,
  FilterBar,
  MetricCard,
  PageHeading,
  downloadCsv,
  formatNumber,
  formatPercent,
} from "@/components/dashboard/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { aggregateRejectionReasons, chartHourAxisProps, groupRecordsByChartHour, rejectionCount, shiftItemGroupKey, shiftItemTotals, type ProductionRecord } from "@/lib/production-data";

export const Route = createFileRoute("/quality")({
  component: QualityPage,
});

function QualityPage() {
  const { filteredRecords, machines, kpis } = useProductionData();

  // Machine-wise rejection data
  const machineRejectionData = useMemo(() => {
    return machines.map((m) => {
      const records = filteredRecords.filter((r) => r.machineId === m.id);
      let opRej = 0;
      let qaRej = 0;
      let formulaRej = 0;
      records.forEach((r) => {
        if (typeof r.rejectedShots === "number") formulaRej += r.rejectedShots;
        else {
          opRej += r.operatorRejections;
          qaRej += r.qaRejections;
        }
      });
      const totalRej = opRej + qaRej + formulaRej;
      const actual = records.reduce((sum, r) => sum + r.actual, 0);
      const rate = actual > 0 ? Number(((totalRej / actual) * 100).toFixed(1)) : 0;

      return {
        name: m.name,
        operatorRejections: opRej,
        qaRejections: qaRej,
        formulaRejections: formulaRej,
        totalRejections: totalRej,
        actual,
        rate,
      };
    });
  }, [filteredRecords, machines]);

  // Hourly Rejection Trends
  const rejectionTrends = useMemo(() => {
    return groupRecordsByChartHour(filteredRecords).map((bucket) => {
      const row = { time: bucket.time, opRej: 0, qaRej: 0, formulaRej: 0, good: 0 };
      for (const record of bucket.records) {
        if (typeof record.rejectedShots === "number") row.formulaRej += record.rejectedShots;
        else {
          row.opRej += record.operatorRejections;
          row.qaRej += record.qaRejections;
        }
        row.good += typeof record.goodShots === "number" ? record.goodShots : 0;
      }
      return row;
    });
  }, [filteredRecords]);

  const reasonBreakdown = useMemo(
    () => aggregateRejectionReasons(filteredRecords).map((row) => ({ id: row.reasonCode, ...row })),
    [filteredRecords],
  );

  const reasonColumns = useMemo(() => [
    {
      key: "label" as const,
      label: "Reason",
      render: (row: { label: string }) => <span className="text-xs">{row.label}</span>,
      sortValue: (row: { label: string }) => row.label,
    },
    {
      key: "quantity" as const,
      label: "Shots",
      render: (row: { quantity: number }) => <span className="tabular-nums text-xs font-semibold">{formatNumber(row.quantity)}</span>,
      sortValue: (row: { quantity: number }) => row.quantity,
    },
  ], []);

  // Table columns
  const itemTotals = useMemo(
    () => new Map(shiftItemTotals(filteredRecords).map((row) => [shiftItemGroupKey(row), row])),
    [filteredRecords],
  );

  const columns = useMemo(() => [
    {
      key: "time" as keyof ProductionRecord,
      label: "Time Slot",
      render: (r: ProductionRecord) => <span className="font-semibold text-xs font-mono">{r.time}</span>,
      sortValue: (r: ProductionRecord) => r.time,
    },
    {
      key: "machine" as keyof ProductionRecord,
      label: "Machine",
      render: (r: ProductionRecord) => <Badge variant="outline">{r.machine}</Badge>,
      sortValue: (r: ProductionRecord) => r.machine,
    },
    {
      key: "part" as keyof ProductionRecord,
      label: "Part / Item Code",
      render: (r: ProductionRecord) => <span className="truncate text-xs font-mono">{r.part}</span>,
      sortValue: (r: ProductionRecord) => r.part,
    },
    {
      key: "actual" as keyof ProductionRecord,
      label: "Total Shots",
      render: (r: ProductionRecord) => <span className="tabular-nums font-medium">{formatNumber(r.actual)}</span>,
      sortValue: (r: ProductionRecord) => r.actual,
    },
    {
      key: "goodShots" as keyof ProductionRecord,
      label: "Actual/OK shots",
      render: (r: ProductionRecord) => (
        <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
          {formatNumber(r.goodShots)}
        </span>
      ),
      sortValue: (r: ProductionRecord) => r.goodShots,
    },
    {
      key: "operatorRejections" as keyof ProductionRecord,
      label: "Operator Rej.",
      render: (r: ProductionRecord) => (
        <span className="tabular-nums font-medium text-amber-600">{typeof r.operatorRejections === "number" ? r.operatorRejections : "—"}</span>
      ),
      sortValue: (r: ProductionRecord) => r.operatorRejections,
    },
    {
      key: "qaRejections" as keyof ProductionRecord,
      label: "QA Rej.",
      render: (r: ProductionRecord) => (
        <span className="tabular-nums font-medium text-destructive">{typeof r.qaRejections === "number" ? r.qaRejections : "—"}</span>
      ),
      sortValue: (r: ProductionRecord) => r.qaRejections,
    },
    {
      key: "id" as keyof ProductionRecord,
      label: "Rejection %",
      render: (r: ProductionRecord) => {
        const rate = itemTotals.get(shiftItemGroupKey(r))?.rejectionPct ?? null;
        return (
          <span className={`tabular-nums font-semibold ${rate != null && rate > 3.0 ? "text-destructive" : "text-foreground"}`}>
            {rate == null ? "—" : `${rate}%`}
          </span>
        );
      },
      sortValue: (r: ProductionRecord) => itemTotals.get(shiftItemGroupKey(r))?.rejectionPct ?? 0,
    },
    {
      key: "operator" as keyof ProductionRecord,
      label: "Inspected By / Operator",
      sortValue: (r: ProductionRecord) => r.operator,
    },
  ], [itemTotals]);

  const handleExport = () => {
    const rows = filteredRecords.map((r) => {
      const group = itemTotals.get(shiftItemGroupKey(r));
      const rej = rejectionCount(r);
      return {
        "Date": r.date,
        "Time": r.time,
        "Machine": r.machine,
        "Part": r.part,
        "Total Production": r.actual,
        "Actual/OK shots": r.goodShots,
        "Operator Rejections": r.operatorRejections,
        "QA Rejections": r.qaRejections,
        "Total Rejections (shots)": group?.totalRejections ?? rej,
        "Rejection Rate %": group?.rejectionPct == null ? "" : `${group.rejectionPct}%`,
        "Off shots": typeof r.offShots === "number" ? r.offShots : "",
        "Reason rows": (r.rejectionEntries ?? []).map((entry) => `${entry.reasonCode}:${entry.quantity}`).join("; "),
        "Rejection comment": r.rejectionComment ?? "",
        "Reason total (shots)": r.reasonRejectionTotal ?? "",
        "Startup on shot": r.startupOnShot ?? "",
        "Blow hole check": r.blowHoleCheck ?? "",
        "Proof machining": r.proofMachining ?? "",
        "Concentricity check": r.concentricityCheck ?? "",
        "Total sacrifice (shots)": r.totalSacrifice ?? "",
        "Rework quantity (shots)": r.reworkQuantity ?? "",
        "Rework reason": r.reworkReason ?? "",
        "NC quantity (shots)": r.ncQuantity ?? "",
        "Total NC (shots)": group?.totalNC ?? "",
        "Actual + NC (shots)": group?.actualPlusNC ?? "",
        "Operator": r.operator,
      };
    });
    downloadCsv(rows, `hpdc-quality-report-${Date.now()}.csv`);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Quality & Defect Telemetry"
        actions={
          <Button onClick={handleExport} size="sm" variant="outline" className="gap-1.5 text-xs">
            <Download className="size-3.5" /> Export Quality CSV
          </Button>
        }
      />

      <FilterBar />

      {/* 6 Key Quality KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <MetricCard
          label="Total Production"
          value={formatNumber(kpis.totalProduction)}
          detail="Total shots cast"
          icon={Boxes}
          accent="primary"
        />
        <MetricCard
          label="Actual/OK shots"
          value={formatNumber(kpis.goodShots)}
          detail={kpis.totalProduction > 0 ? `${kpis.qualityPct}% shot yield.` : "No production shots"}
          icon={CheckCircle2}
          accent="primary"
        />
        <MetricCard
          label="Rejected Production"
          value={formatNumber(kpis.totalRejections)}
          detail="Recorded rejections"
          icon={AlertOctagon}
          accent="danger"
        />
        <MetricCard
          label="Rejection Rate"
          value={`${kpis.rejectionRate}%`}
          detail=""
          icon={Percent}
          accent="info"
        />
        <MetricCard
          label="Operator Rejections"
          value={formatNumber(kpis.operatorRejections)}
          detail="Visual & cold shut"
          icon={UserX}
          accent="warning"
        />
        <MetricCard
          label="QA Rejections"
          value={formatNumber(kpis.qaRejections)}
          detail="Porosity & dimensional"
          icon={ShieldAlert}
          accent="danger"
        />
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Machine-wise Rejection Chart */}
        <Card className="rounded-md border-border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Machine-wise Rejection Distribution</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={machineRejectionData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#1e293b", color: "#fff", borderRadius: "6px", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
                  <Bar dataKey="operatorRejections" name="Operator Scrap (shots)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="qaRejections" name="QA Rejection (shots)" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  {machineRejectionData.some((row) => row.formulaRejections > 0) && (
                    <Bar dataKey="formulaRejections" name="Recorded rejections" fill="#b45309" radius={[4, 4, 0, 0]} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Quality Defect Breakdown per Hour */}
        <Card className="rounded-md border-border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Defect Volume Trend by Time Slot</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rejectionTrends} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                  <XAxis dataKey="time" {...chartHourAxisProps(rejectionTrends)} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#1e293b", color: "#fff", borderRadius: "6px", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
                  <Line type="monotone" dataKey="opRej" name="Operator Rejections" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="qaRej" name="QA Rejections" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                  {rejectionTrends.some((row) => row.formulaRej > 0) && (
                    <Line type="monotone" dataKey="formulaRej" name="Recorded rejections" stroke="#b45309" strokeWidth={2} dot={{ r: 3 }} />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <DataTable
        title="Reason-wise rejections"
        description="Records without reason rows are omitted."
        rows={reasonBreakdown}
        columns={reasonColumns}
        searchPlaceholder="Search reason..."
        emptyText="No reason-wise rejections are saved for the current filters."
        filename="hpdc-reason-rejections.csv"
        searchValue={(row) => `${row.label} ${row.reasonCode}`}
      />

      {/* Rejection Inspection Table */}
      <DataTable
        title="Quality Inspection Log"
        rows={filteredRecords}
        columns={columns}
        searchPlaceholder="Search machine, part, operator..."
        filename="hpdc-quality-records.csv"
        searchValue={(r) => `${r.machine} ${r.part} ${r.operator} ${r.time} ${r.shift}`}
      />
    </div>
  );
}
