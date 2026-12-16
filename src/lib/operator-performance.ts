import type { OctoberOperatorPlan } from "@/lib/october-operator-plan";

/** Performance = total actual / total plan. A missing total or a zero plan stays blank. */
export function totalActualOverTotalPlan(
  totalPlan: number | null | undefined,
  totalActual: number | null | undefined,
): number | null {
  if (typeof totalPlan !== "number" || typeof totalActual !== "number") return null;
  if (!Number.isFinite(totalPlan) || !Number.isFinite(totalActual) || totalPlan === 0) return null;
  return totalActual / totalPlan;
}

export function operatorPlanTotals(row: OctoberOperatorPlan): {
  totalPlan: number | null;
  totalActual: number | null;
  performance: number | null;
} {
  const plans = row.machines
    .map((item) => item.plan)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const actuals = row.machines
    .map((item) => item.actual)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const totalPlan = plans.length > 0 ? plans.reduce((sum, value) => sum + value, 0) : null;
  const totalActual = actuals.length > 0 ? actuals.reduce((sum, value) => sum + value, 0) : null;
  return {
    totalPlan,
    totalActual,
    performance: totalActualOverTotalPlan(totalPlan, totalActual),
  };
}
