import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ClockAlert,
  Gauge,
  Percent,
  TrendingUp,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

import { useProductionData } from "@/context/production-data-context";
import { ROLE_ACCESS } from "@/lib/demo-access";
import {
  calculateMachineMetrics,
  chartHourAxisProps,
  groupRecordsByChartHour,
  formatIdleHours,
  recordProductionQuantity,
  recordProductionShots,
  roundProductionNumber,
  summedActualPlusNC,
  summedShiftMachineCounters,
  type MachineSummary,
} from "@/lib/production-data";
import {
  FilterBar,
  MetricCard,
  PageHeading,
  formatNumber,
  formatPercent,
  statusBadge,
} from "@/components/dashboard/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  component: OverviewPage,
});

function OverviewPage() {
  const { filteredRecords, filteredDowntime, kpis, machines, records, session, permissions } = useProductionData();
  const access = session ? ROLE_ACCESS[session.role] : null;
  const productionShots = useMemo(
    () => roundProductionNumber(filteredRecords.reduce((sum, record) => sum + recordProductionShots(record), 0)),
    [filteredRecords],
  );
  const totalQuantity = useMemo(
    () => roundProductionNumber(filteredRecords.reduce((sum, record) => sum + recordProductionQuantity(record), 0)),
    [filteredRecords],
  );
  const actualPlusNC = useMemo(() => summedActualPlusNC(filteredRecords), [filteredRecords]);
  const shiftCounters = useMemo(
    () => summedShiftMachineCounters(filteredRecords, records),
    [filteredRecords, records],
  );

  // Hourly production: Target vs Actual
  const hourlyData = useMemo(() => {
    return groupRecordsByChartHour(filteredRecords)
      .map((bucket) => {
        const row = { time: bucket.time, target: 0, actual: 0, good: 0 };
        for (const record of bucket.records) {
          row.target += record.target;
          row.actual += record.actual;
          row.good += typeof record.goodShots === "number" ? record.goodShots : 0;
        }
        return row;
      })
      .filter((item) => item.target > 0 || item.actual > 0);
  }, [filteredRecords]);

  // Machine-wise dynamic production performance
  const machineChartData = useMemo(() => {
    return machines.map((machine) => {
      const metrics = calculateMachineMetrics(machine, filteredRecords, filteredDowntime);

      return {
        name: machine.name,
        target: metrics.target,
        actual: metrics.actual,
        rejections: metrics.rejections,
        estimatedDowntime: metrics.estimatedDowntimeMinutes,
        achievement: metrics.achievementPct,
      };
    });
  }, [filteredRecords, filteredDowntime, machines]);

  return (
    <div className="space-y-6">
      <PageHeading
        title={access?.dashboardTitle ?? "HPDC Plant Overview"}
        description={access?.dashboardDescription ?? "Saved production records."}
        actions={
          <div className="flex items-center gap-2">
            {permissions.addRecords && (
              <Link to="/production">
                <Button size="sm" className="gap-1.5 text-xs">
                  Add production record
                </Button>
              </Link>
            )}
            <Link to="/production">
              <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                Production Log <ArrowRight className="size-3.5" />
              </Button>
            </Link>
          </div>
        }
      />

      <FilterBar />

      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 [&>div]:h-full [&_.text-2xl]:text-3xl">
          <MetricCard
            label="Production Shots"
            value={formatNumber(productionShots)}
            detail={`${formatNumber(kpis.goodShots)} Actual/OK shots`}
            icon={Boxes}
            accent="primary"
          />
          <MetricCard
            label="Machine Counter Shots (Per Shift)"
            value={shiftCounters.total == null ? "N/A" : `${formatNumber(shiftCounters.total)} shots`}
            detail={shiftCounters.total == null
              ? "No saved counters for filtered shifts."
              : shiftCounters.shiftsWithoutCounter > 0
                ? `${shiftCounters.shiftsWithCounter} of ${shiftCounters.shiftsWithCounter + shiftCounters.shiftsWithoutCounter} filtered shifts have a counter; missing counters excluded.`
                : "Latest counter for each filtered shift."}
            icon={Gauge}
            accent="info"
          />
          <MetricCard
            label="Shift Shortage/Excess (Per Shift)"
            value={kpis.shiftShortageExcess == null ? "—" : formatNumber(kpis.shiftShortageExcess)}
            detail="Positive is excess; each filtered shift is counted once."
            icon={TrendingUp}
            accent="info"
          />
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 [&>div]:h-full">
          <MetricCard
            label="Total Quantity"
            value={formatNumber(totalQuantity)}
            detail="Production shots x cavity."
            icon={Boxes}
            accent="primary"
          />
          <MetricCard
            label="Actual"
            value={formatNumber(actualPlusNC)}
            detail="Actual/OK shots + Total NC."
            icon={CheckCircle2}
            accent="primary"
          />
          <MetricCard
            label="Production Target"
            value={formatNumber(kpis.productionTarget)}
            detail={`Delta: ${formatNumber(productionShots - kpis.productionTarget)}`}
            icon={Activity}
            accent="info"
          />
          <MetricCard
            label="Achievement"
            value={formatPercent(kpis.achievementPct)}
            detail=" "
            icon={TrendingUp}
            accent="info"
          />
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 [&>div]:h-full">
          <MetricCard
            label="Actual/OK Shots"
            value={formatNumber(kpis.goodShots)}
            detail={productionShots > 0 ? `Shot yield ${formatPercent(kpis.qualityPct)}.` : "No production shots"}
            icon={CheckCircle2}
            accent="primary"
          />
          <MetricCard
            label="Total Rejections"
            value={formatNumber(kpis.totalRejections)}
            detail={`${kpis.rejectionRate}% of production shots`}
            icon={AlertOctagon}
            accent={kpis.rejectionRate > 3 ? "danger" : "info"}
          />
          <MetricCard
            label="Off Shots"
            value={formatNumber(kpis.offShots)}
            detail=" "
            icon={Activity}
            accent="info"
          />
          <MetricCard
            label="Idle Hrs"
            value={formatIdleHours(kpis.estimatedDowntimeMinutes)}
            detail=""
            icon={ClockAlert}
            accent="warning"
          />
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Hourly Production: Target vs Actual */}
        <Card className="rounded-md border-border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Hourly Production: Target vs Actual</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                  <XAxis dataKey="time" {...chartHourAxisProps(hourlyData)} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#1e293b", color: "#fff", borderRadius: "6px", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
                  <Bar dataKey="target" name="Target (shots)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="actual" name="Production (shots)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Machine-wise Performance */}
        <Card className="rounded-md border-border shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Machine-wise Performance</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={machineChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#1e293b", color: "#fff", borderRadius: "6px", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
                  <Bar dataKey="actual" name="Production (shots)" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="target" name="Target (shots)" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Production Trends Chart */}
      <Card className="rounded-md border-border shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Production and Actual/OK shots</CardTitle>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="goodGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                <XAxis dataKey="time" {...chartHourAxisProps(hourlyData)} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1e293b", color: "#fff", borderRadius: "6px", fontSize: "12px" }}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
                <Area type="monotone" dataKey="actual" name="Production (shots)" stroke="#0284c7" fillOpacity={1} fill="url(#actualGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="good" name="Actual/OK shots" stroke="#10b981" fillOpacity={1} fill="url(#goodGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Machine Performance Summary Table */}
      <Card className="rounded-md border-border shadow-none">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base font-semibold">Machine Performance Summary</CardTitle>
          </div>
          <Link to="/machines">
            <Button variant="ghost" size="sm" className="gap-1 text-xs">
              View All Machines <ArrowRight className="size-3.5" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="text-xs font-semibold uppercase">Machine</TableHead>
                  <TableHead className="text-xs font-semibold uppercase">Tonnage</TableHead>
                  <TableHead className="text-xs font-semibold uppercase">Status</TableHead>
                  <TableHead className="text-xs font-semibold uppercase text-right">Target (shots)</TableHead>
                  <TableHead className="text-xs font-semibold uppercase text-right">Production (shots)</TableHead>
                  <TableHead className="text-xs font-semibold uppercase text-right">Achievement %</TableHead>
                  <TableHead className="text-xs font-semibold uppercase text-right">Idle Hrs</TableHead>
                  <TableHead className="text-xs font-semibold uppercase text-right">Recorded rejections</TableHead>
                  <TableHead className="text-xs font-semibold uppercase text-center">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {machineChartData.map((m) => {
                  const rawMachine = machines.find((item) => item.name === m.name);
                  return (
                    <TableRow key={m.name}>
                      <TableCell className="font-semibold">{m.name}</TableCell>
                      <TableCell className="text-muted-foreground">{rawMachine?.tonnage}T</TableCell>
                      <TableCell>{statusBadge(rawMachine?.status || "Running")}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatNumber(m.target)}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatNumber(m.actual)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        <span className="font-semibold tabular-nums">
                          {m.achievement}%
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatIdleHours(m.estimatedDowntime)}</TableCell>
                      <TableCell className="text-right tabular-nums text-destructive font-medium">{m.rejections}</TableCell>
                      <TableCell className="text-center">
                        <Link to="/machines">
                          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">
                            Details
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
