import { differenceInCalendarDays } from 'date-fns';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import { parseIsoDate } from '@/constants/dates';
import { fromMinorUnits } from '@/constants/money';
import type { AllowancePeriod } from '@/types/BudgetPlan';

// The figures Today's slab draws, from the simple budget or the full plan.
export type Spendable = {
  safeToSpend: number | null;
  budget: number | null;
  timeProgress: number;
  daysRemaining: number;
  // Null for the simple budget, which is always monthly.
  period: AllowancePeriod | null;
};

export const spendableOfPlan = (active: ActivePlan, now: Date): Spendable => {
  const { allowance } = active.month;
  const { currency } = active.ledger.plan;
  const first = parseIsoDate(allowance.range.from);
  const last = parseIsoDate(allowance.range.to);
  const days = differenceInCalendarDays(last, first) + 1;
  const daysRemaining = differenceInCalendarDays(last, now) + 1;

  return {
    safeToSpend: fromMinorUnits(allowance.left, currency),
    budget: fromMinorUnits(allowance.total, currency),
    timeProgress: ((days - daysRemaining + 1) * 100) / days,
    daysRemaining,
    period: allowance.period,
  };
};

const PACE_AHEAD_POINTS = 8;

// Spending money used up faster than its week or month goes by.
export const isAheadOfPlan = (spendable: Spendable): boolean => {
  if (null === spendable.budget || null === spendable.safeToSpend) {
    return false;
  }

  const used =
    ((spendable.budget - spendable.safeToSpend) * 100) /
    Math.max(spendable.budget, 1);

  return PACE_AHEAD_POINTS < used - spendable.timeProgress;
};
