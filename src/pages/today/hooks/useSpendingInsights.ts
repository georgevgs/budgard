import { useMemo } from 'react';
import { getDaysInMonth } from 'date-fns';
import TrendingUp from 'lucide-react/dist/esm/icons/trending-up';
import TrendingDown from 'lucide-react/dist/esm/icons/trending-down';
import Wallet from 'lucide-react/dist/esm/icons/wallet';
import Gauge from 'lucide-react/dist/esm/icons/gauge';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Expense } from '@/types/Expense';
import type { Category } from '@/types/Category';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { formatCurrency } from '@/constants/utils';
import {
  buildWeeklyAnomalies,
  type WeeklyAnomaly,
} from '@/constants/weeklyAnomalies';
import type { TranslateFunction } from '@/constants/translate';
import type { SpendingPace } from '@/pages/today/utils/spendingPace';

export type Insight = {
  id: string;
  icon: LucideIcon;
  text: string;
  variant: 'default' | 'warning' | 'positive';
};

export type SpendingInsightsParams = {
  expenses: Expense[];
  pace: SpendingPace;
  safeToSpend: number | null;
  monthComparison: { thisMonthAmount: number };
  upcomingThisMonth: number;
  categories: Category[];
  defaultCurrency: string;
};

const MIN_DAYS_FOR_TRENDS = 7;

export const useSpendingInsights = (
  params: SpendingInsightsParams,
): Insight[] => {
  const {
    expenses,
    pace,
    safeToSpend,
    monthComparison,
    upcomingThisMonth,
    categories,
    defaultCurrency,
  } = params;
  const { t } = useTranslation();
  const now = useCurrentDate();
  const thisMonthAmount = monthComparison.thisMonthAmount;

  return useMemo(() => {
    const dayOfMonth = now.getDate();
    const daysInMonth = getDaysInMonth(now);
    const anomalies = buildWeeklyAnomalies({ now, expenses, categories });
    const topAnomaly = anomalies[0] ?? null;

    const insights: (Insight | null)[] = [
      weeklyAnomalyInsight({ anomaly: topAnomaly, t }),
      dailyBudgetRemainingInsight({
        safeToSpend,
        dayOfMonth,
        daysInMonth,
        defaultCurrency,
        t,
      }),
      spendingPaceInsightOrNull({
        pace,
        isOverPlan: null !== safeToSpend && safeToSpend < 0,
        dayOfMonth,
        t,
      }),
      monthProjectionInsight({
        thisMonthAmount,
        everydaySpent: pace.everydaySpent,
        upcomingThisMonth,
        dayOfMonth,
        daysInMonth,
        defaultCurrency,
        t,
      }),
    ];

    return insights.filter((i): i is Insight => i !== null);
  }, [
    expenses,
    categories,
    pace,
    safeToSpend,
    thisMonthAmount,
    upcomingThisMonth,
    defaultCurrency,
    now,
    t,
  ]);
};

// ─── Insight builders ───────────────────────────────────────────────────────

type WeeklyAnomalyArgs = {
  anomaly: WeeklyAnomaly | null;
  t: TranslateFunction;
};

const weeklyAnomalyInsight = (args: WeeklyAnomalyArgs): Insight | null => {
  const { anomaly, t } = args;
  if (!anomaly) {
    return null;
  }

  const multiple = anomaly.ratio.toFixed(1).replace(/\.0$/, '');

  if (anomaly.direction === 'up') {
    return {
      id: 'weeklyAnomalyUp',
      icon: TrendingUp,
      text: t('analytics.insights.weeklyAnomalyUp', {
        name: anomaly.categoryName,
        multiple,
      }),
      variant: 'warning',
    };
  }

  return {
    id: 'weeklyAnomalyDown',
    icon: TrendingDown,
    text: t('analytics.insights.weeklyAnomalyDown', {
      name: anomaly.categoryName,
      multiple,
    }),
    variant: 'positive',
  };
};

type DailyArgs = {
  safeToSpend: number | null;
  dayOfMonth: number;
  daysInMonth: number;
  defaultCurrency: string;
  t: TranslateFunction;
};

const dailyBudgetRemainingInsight = (args: DailyArgs): Insight | null => {
  const { safeToSpend, dayOfMonth, daysInMonth, defaultCurrency, t } = args;
  if (null === safeToSpend) {
    return null;
  }

  const daysRemaining = daysInMonth - dayOfMonth + 1;

  if (safeToSpend <= 0) {
    return {
      id: 'dailyBudgetRemaining',
      icon: Wallet,
      text: t('analytics.insights.budgetExceeded', {
        amount: formatCurrency(Math.abs(safeToSpend), defaultCurrency),
      }),
      variant: 'warning',
    };
  }

  const dailyAllowance = safeToSpend / daysRemaining;

  let variant: Insight['variant'] = 'positive';
  if (dailyAllowance < 10) {
    variant = 'warning';
  }

  return {
    id: 'dailyBudgetRemaining',
    icon: Wallet,
    text: t('analytics.insights.dailyBudgetRemaining', {
      amount: formatCurrency(dailyAllowance, defaultCurrency),
      days: daysRemaining,
    }),
    variant,
  };
};

type PaceArgs = {
  pace: SpendingPace;
  /** Past the plan once bills and savings are counted. */
  isOverPlan: boolean;
  dayOfMonth: number;
  t: TranslateFunction;
};

// Measured against the everyday budget, what is left once this month's bills
// are set aside. Measured against the whole budget, rent on the 1st read as
// "60% used, 3% through the month" for a fortnight of spending nothing.
// The everyday budget does not hold the savings target, so a month past its
// plan can still pace slowly here. It gets no praise then.
const spendingPaceInsightOrNull = (args: PaceArgs): Insight | null => {
  const { pace, dayOfMonth } = args;
  const isMeasurable =
    null !== pace.everydayBudget &&
    0 < pace.everydayBudget &&
    MIN_DAYS_FOR_TRENDS <= dayOfMonth &&
    0 < pace.everydaySpent;

  if (isMeasurable) {
    return paceInsightOrNull(pace, args.isOverPlan, args.t);
  } else {
    return null;
  }
};

const paceInsightOrNull = (
  pace: SpendingPace,
  isOverPlan: boolean,
  t: TranslateFunction,
): Insight | null => {
  const percents = {
    budgetPercent: Math.round(pace.everydayProgress),
    timePercent: Math.round(pace.timeProgress),
  };

  if ('ahead' === pace.band) {
    return {
      id: 'spendingPace',
      icon: Gauge,
      text: t('analytics.insights.spendingPaceAhead', percents),
      variant: 'warning',
    };
  } else if ('behind' === pace.band && false === isOverPlan) {
    return {
      id: 'spendingPace',
      icon: Gauge,
      text: t('analytics.insights.spendingPaceBehind', percents),
      variant: 'positive',
    };
  } else {
    return null;
  }
};

type ProjectionArgs = {
  thisMonthAmount: number;
  everydaySpent: number;
  upcomingThisMonth: number;
  dayOfMonth: number;
  daysInMonth: number;
  defaultCurrency: string;
  t: TranslateFunction;
};

// Month-end estimate: what is already spent, the bills still due, and everyday
// spending carried on at its own daily rate. Extrapolating the whole total
// multiplied a rent paid once by every remaining day of the month.
const monthProjectionInsight = (args: ProjectionArgs): Insight | null => {
  const { thisMonthAmount, dayOfMonth, daysInMonth, defaultCurrency, t } = args;
  const isProjectable =
    0 !== thisMonthAmount &&
    MIN_DAYS_FOR_TRENDS <= dayOfMonth &&
    dayOfMonth < daysInMonth - 1;
  const projected = projectMonthEnd(args);

  if (isProjectable && thisMonthAmount * 1.05 < projected) {
    return {
      id: 'monthProjection',
      icon: TrendingUp,
      text: t('analytics.insights.monthProjection', {
        amount: formatCurrency(projected, defaultCurrency),
      }),
      variant: 'warning',
    };
  } else {
    return null;
  }
};

export const projectMonthEnd = (args: {
  thisMonthAmount: number;
  everydaySpent: number;
  upcomingThisMonth: number;
  dayOfMonth: number;
  daysInMonth: number;
}): number => {
  const everydayPerDay = Math.max(args.everydaySpent, 0) / args.dayOfMonth;
  const daysLeft = args.daysInMonth - args.dayOfMonth;

  return Math.round(
    args.thisMonthAmount + args.upcomingThisMonth + everydayPerDay * daysLeft,
  );
};
