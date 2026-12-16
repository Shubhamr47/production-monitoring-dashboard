import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ClockAlert, Layers } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import { useProductionData } from "@/context/production-data-context";
import { DataTable, FilterBar, MetricCard, PageHeading } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DieIdlePanel } from "@/components/dashboard/workbook-panels";
import { estimatedDowntimeFromRecords, formatIdleHours, type EstimatedDowntimeRow } from "@/lib/production-data";

export const Route = createFileRoute("/downtime")({
  component: DowntimePage,
});

function DowntimePage() {
  const { filteredRecords, permissions } = useProductionData();
  const estimatedRows = useMemo(() => estimatedDowntimeFromRecords(filteredRecords), [filteredRecords]);
  const estimatedMinutes = estimatedRows.reduce((sum, row) => sum + row.estimatedDowntimeMinutes, 0);
  const estimatedByReason = useMemo(() => {
    const totals = new Map<string, number>();
    estimatedRows.forEach((row) => {
      const label = row.idleReason || "Not coded";
      totals.set(label, (totals.get(label) ?? 0) + row.estimatedDowntimeMinutes);
    });
    return Array.from(totals.entries())
      .map(([reason, duration]) => ({ reason, duration }))
      .filter((row) => row.duration > 0)
      .sort((a, b) => b.duration - a.duration);
  }, [estimatedRows]);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Downtime & Stoppage Analysis"
        description="Idle Hrs from saved production records."
/>

      <FilterBar />

      <DieIdlePanel />

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <MetricCard
            label="Idle Hrs"
            value={formatIdleHours(estimatedMinutes)}
            detail=""
            icon={ClockAlert}
            accent="warning"
          />
          <MetricCard
            label="Records with Idle Hrs"
            value={String(estimatedRows.length)}
            detail="Idle code or a saved value"
            icon={Layers}
            accent="info"
          />
        </div>
        {estimatedByReason.length > 0 && (
          <Card className="rounded-md border-border shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Idle Hrs by idle reason</CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={estimatedByReason} layout="vertical" margin={{ top: 5, right: 20, left: 30, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.3} />
                    <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(value) => formatIdleHours(Number(value))} />
                    <YAxis dataKey="reason" type="category" tick={{ fontSize: 11 }} width={140} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#1e293b", color: "#fff", borderRadius: "6px", fontSize: "12px" }}
                      formatter={(val) => [formatIdleHours(Number(val)), "Idle Hrs"]}
                    />
                    <Bar dataKey="duration" name="Idle Hrs" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}
        <DataTable
          title="Idle Hrs from production records"
          description="Can be negative."
          rows={estimatedRows}
          columns={[
            {
              key: "time" as keyof EstimatedDowntimeRow,
              label: "Time",
              render: (row: EstimatedDowntimeRow) => <span className="font-mono text-xs font-semibold">{row.time}</span>,
              sortValue: (row: EstimatedDowntimeRow) => row.time,
            },
            {
              key: "date" as keyof EstimatedDowntimeRow,
              label: "Date",
              sortValue: (row: EstimatedDowntimeRow) => row.date,
            },
            {
              key: "machine" as keyof EstimatedDowntimeRow,
              label: "Machine",
              render: (row: EstimatedDowntimeRow) => <Badge variant="outline">{row.machine}</Badge>,
              sortValue: (row: EstimatedDowntimeRow) => row.machine,
            },
            {
              key: "shift" as keyof EstimatedDowntimeRow,
              label: "Shift",
              sortValue: (row: EstimatedDowntimeRow) => row.shift,
            },
            {
              key: "idleReason" as keyof EstimatedDowntimeRow,
              label: "Idle reason",
              render: (row: EstimatedDowntimeRow) => <span className="text-xs">{row.idleReason || "—"}</span>,
              sortValue: (row: EstimatedDowntimeRow) => row.idleReason,
            },
            {
              key: "estimatedDowntimeMinutes" as keyof EstimatedDowntimeRow,
              label: "Idle Hrs",
              render: (row: EstimatedDowntimeRow) => <span className="font-bold tabular-nums">{formatIdleHours(row.estimatedDowntimeMinutes)}</span>,
              exportValue: (row: EstimatedDowntimeRow) => formatIdleHours(row.estimatedDowntimeMinutes),
              sortValue: (row: EstimatedDowntimeRow) => row.estimatedDowntimeMinutes,
            },
          ]}
          searchPlaceholder="Search idle reason, machine, shift..."
          filename="hpdc-idle-hrs.csv"
          allowExport={permissions.exportRecords}
          searchValue={(row) => `${row.idleReason} ${row.idleCode} ${row.machine} ${row.shift} ${row.time}`}
          emptyText="No Idle Hrs value is saved for the current filters."
        />
      </div>

    </div>
  );
}
