import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Award,
  CheckCircle2,
  Download,
  HardHat,
  Percent,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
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
import { OCTOBER_OPERATOR_PLAN } from "@/lib/october-operator-plan";
import { operatorPlanTotals, totalActualOverTotalPlan } from "@/lib/operator-performance";
import { rejectionCount } from "@/lib/production-data";
import {
  DataTable,
  FilterBar,
  MetricCard,
  PageHeading,
  downloadCsv,
  formatNumber,
} from "@/components/dashboard/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/operators")({
  component: OperatorsPage,
});

type OperatorMetric = {
  id: string;
  name: string;
  assignedMachine: string;
  shift: string;
  target: number;
  actual: number;
  goodShots: number;
  offShots: number;
  rejections: number;
  achievementPct: number | null;
  qualityPct: number;
  rejectionRate: number;
};

function OperatorsPage() {
  const { filteredRecords } = useProductionData();

  // Aggregate by operator
  const operatorData = useMemo(() => {
    const map = new Map<string, {
      name: string;
      machines: Set<string>;
      shifts: Set<string>;
      target: number;
      actual: number;
      goodShots: number;
      goodBase: number;
      offShots: number;
      rejections: number;
    }>();

    filteredRecords.forEach((r) => {
      const op = r.operator || "Unknown Operator";
      const existing = map.get(op) || {
        name: op,
        machines: new Set<string>(),
        shifts: new Set<string>(),
        target: 0,
        actual: 0,
        goodShots: 0,
        goodBase: 0,
        offShots: 0,
        rejections: 0,
      };

      existing.machines.add(r.machine);
      existing.shifts.add(r.shift);
      existing.target += r.target;
      existing.actual += r.actual;
      if (typeof r.goodShots === "number") {
        existing.goodShots += r.goodShots;
        existing.goodBase += r.actual;
      }
      existing.offShots += typeof r.offShots === "number" ? r.offShots : 0;
      existing.rejections += rejectionCount(r);
      map.set(op, existing);
    });

    const list: OperatorMetric[] = [];
    map.forEach((item, name) => {
      const rejections = item.rejections;
      const performance = totalActualOverTotalPlan(item.target, item.actual);
      const achievementPct = performance == null ? null : Number((performance * 100).toFixed(1));
      const qualityPct = item.goodBase > 0 ? Number(((item.goodShots / item.goodBase) * 100).toFixed(1)) : 0;
      const rejectionRate = item.actual > 0 ? Number(((rejections / item.actual) * 100).toFixed(1)) : 0;

      list.push({
        id: `op-${name.toLowerCase().replace(/\s+/g, "-")}`,
        name,
        assignedMachine: Array.from(item.machines).join(", "),
        shift: Array.from(item.shifts).join(", "),
        target: item.target,
        actual: item.actual,
        goodShots: item.goodShots,
        offShots: item.offShots,
        rejections,
        achievementPct,
        qualityPct,
        rejectionRate,
      });
    });

    return list.sort((a, b) => (b.achievementPct ?? -1) - (a.achievementPct ?? -1));
  }, [filteredRecords]);

  // Overall statistics
  const topPerformer = operatorData.find((operator) => operator.achievementPct != null)?.name || "N/A";
  const ratedOperators = operatorData.filter((operator) => operator.achievementPct != null);
  const avgAchievement = ratedOperators.length > 0
    ? (ratedOperators.reduce((sum, o) => sum + (o.achievementPct ?? 0), 0) / ratedOperators.length).toFixed(1)
    : "—";
  const totalOpActual = operatorData.reduce((sum, o) => sum + o.actual, 0);

  const columns = useMemo(() => [
    {
      key: "name" as keyof OperatorMetric,
      label: "Operator Name",
      render: (o: OperatorMetric) => (
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
            {o.name.split(" ").map((n) => n[0]).join("")}
          </span>
          <span className="font-semibold text-foreground">{o.name}</span>
        </div>
      ),
      sortValue: (o: OperatorMetric) => o.name,
    },
    {
      key: "assignedMachine" as keyof OperatorMetric,
      label: "Assigned Machine",
      render: (o: OperatorMetric) => (
        <span className="text-xs font-medium">{o.assignedMachine}</span>
      ),
      sortValue: (o: OperatorMetric) => o.assignedMachine,
    },
    {
      key: "shift" as keyof OperatorMetric,
      label: "Shift",
      render: (o: OperatorMetric) => <Badge variant="secondary" className="text-xs">{o.shift}</Badge>,
      sortValue: (o: OperatorMetric) => o.shift,
    },
    {
      key: "target" as keyof OperatorMetric,
      label: "Production Target",
      render: (o: OperatorMetric) => <span className="tabular-nums font-medium text-muted-foreground">{formatNumber(o.target)}</span>,
      sortValue: (o: OperatorMetric) => o.target,
    },
    {
      key: "actual" as keyof OperatorMetric,
      label: "Actual Production",
      render: (o: OperatorMetric) => <span className="tabular-nums font-bold text-foreground">{formatNumber(o.actual)}</span>,
      sortValue: (o: OperatorMetric) => o.actual,
    },
    {
      key: "achievementPct" as keyof OperatorMetric,
      label: "Performance (production / target)",
      render: (o: OperatorMetric) => (
        <span className="tabular-nums font-bold text-foreground">
          {o.achievementPct == null ? "—" : `${o.achievementPct}%`}
        </span>
      ),
      sortValue: (o: OperatorMetric) => o.achievementPct ?? -1,
    },
    {
      key: "rejections" as keyof OperatorMetric,
      label: "Recorded rejections",
      render: (o: OperatorMetric) => (
        <span className="tabular-nums font-medium text-destructive">{o.rejections} shots</span>
      ),
      sortValue: (o: OperatorMetric) => o.rejections,
    },
    {
      key: "offShots" as keyof OperatorMetric,
      label: "Off shots",
      render: (o: OperatorMetric) => <span className="tabular-nums">{formatNumber(o.offShots)}</span>,
      sortValue: (o: OperatorMetric) => o.offShots,
    },
    {
      key: "rejectionRate" as keyof OperatorMetric,
      label: "Rejection rate",
      render: (o: OperatorMetric) => <span className="tabular-nums font-medium">{o.rejectionRate}%</span>,
      sortValue: (o: OperatorMetric) => o.rejectionRate,
    },
    {
      key: "qualityPct" as keyof OperatorMetric,
      label: "Shot yield",
      render: (o: OperatorMetric) => (
        <span className="tabular-nums text-xs font-medium text-emerald-600 dark:text-emerald-400">
          {o.qualityPct}%
        </span>
      ),
      sortValue: (o: OperatorMetric) => o.qualityPct,
    },
  ], []);

  const handleExport = () => {
    const rows = operatorData.map((o) => ({
      "Operator Name": o.name,
      "Assigned Machine": o.assignedMachine,
      "Shift": o.shift,
      "Production Target": o.target,
      "Actual Production": o.actual,
      "Performance (production / target) %": o.achievementPct == null ? "" : `${o.achievementPct}%`,
      "Off shots": o.offShots,
      "Rejections (shots)": o.rejections,
      "Rejection rate %": `${o.rejectionRate}%`,
      "Shot yield %": `${o.qualityPct}%`,
    }));
    downloadCsv(rows, `hpdc-operator-performance-${Date.now()}.csv`);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Shift Operator Performance"
        description="October workbook is separate from production records."
        actions={
          <Button onClick={handleExport} size="sm" variant="outline" className="gap-1.5 text-xs">
            <Download className="size-3.5" /> Export Operator CSV
          </Button>
        }
      />

      <FilterBar />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <MetricCard
          label="Active Operators"
          value={String(operatorData.length)}
          detail=""
          icon={Users}
          accent="primary"
        />
        <MetricCard
          label="Top Performer"
          value={topPerformer}
          detail="Highest production / target"
          icon={Award}
          accent="primary"
        />
        <MetricCard
          label="Average performance"
          value={`${avgAchievement}%`}
          detail="Across active shifts"
          icon={TrendingUp}
          accent="info"
        />
        <MetricCard
          label="Operator Total Cast"
          value={formatNumber(totalOpActual)}
          detail="shots"
          icon={UserCheck}
          accent="primary"
        />
      </div>

      <Card className="rounded-md border-border shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">October 2026 operator workbook</CardTitle>
          <p className="text-xs text-muted-foreground">Plan / actual. Blank cells are omitted.</p>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Employee</TableHead>
                  {OCTOBER_OPERATOR_PLAN[0]?.machines.map((machine) => (
                    <TableHead key={machine.machine} className="text-xs">{machine.machine}</TableHead>
                  ))}
                  <TableHead className="text-xs text-right">Total plan</TableHead>
                  <TableHead className="text-xs text-right">Total actual</TableHead>
                  <TableHead className="text-xs text-right">Performance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {OCTOBER_OPERATOR_PLAN.map((row) => {
                  const totals = operatorPlanTotals(row);
                  return (
                    <TableRow key={row.serial ?? row.name}>
                      <TableCell className="text-xs font-semibold">{row.name}</TableCell>
                      {row.machines.map((machine) => (
                        <TableCell key={machine.machine} className="text-xs tabular-nums">
                          {machine.plan == null && machine.actual == null ? "—" : `${machine.plan ?? "—"} / ${machine.actual ?? "—"}`}
                        </TableCell>
                      ))}
                      <TableCell className="text-right text-xs tabular-nums">{totals.totalPlan ?? "—"}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">{totals.totalActual ?? "—"}</TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        {totals.performance == null ? "—" : `${(totals.performance * 100).toFixed(2)}%`}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Operator Target vs Actual Chart */}
      <Card className="rounded-md border-border shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Operator Production Attainment</CardTitle>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={operatorData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1e293b", color: "#fff", borderRadius: "6px", fontSize: "12px" }}
                />
                <Bar dataKey="target" name="Target (shots)" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" name="Production (shots)" fill="#0284c7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Operator Searchable Performance Table */}
      <DataTable
        title="Operator Productivity Leaderboard"
        description="Production and quality metrics by operator."
        rows={operatorData}
        columns={columns}
        searchPlaceholder="Search operator name, machine, shift..."
        filename="hpdc-operator-performance.csv"
        searchValue={(o) => `${o.name} ${o.assignedMachine} ${o.shift}`}
      />
    </div>
  );
}
