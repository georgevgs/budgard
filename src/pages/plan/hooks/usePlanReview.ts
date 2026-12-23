import { useTranslation } from 'react-i18next';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import { fromMinorUnits, toMinorUnits } from '@/constants/money';
import { listGroups } from '@/pages/plan/utils/planGroups';
import { buildPlanReview } from '@/pages/plan/utils/planReview';
import { usualSpending } from '@/pages/plan/utils/starterPlan';
import { amountOrZero, isAmountOrEmpty } from '@/pages/plan/utils/typedAmount';
import { wholeInput } from '@/pages/plan/utils/wholeInput';

/** The key of the first saving of a plan that has none. */
export const FIRST_SAVINGS = 'first';

type PlanReviewInput = {
  active: ActivePlan;
  now: Date;
  /** What the user changed, by allocation. The rest keeps its amount. */
  typed: Record<string, string>;
};

// The plan as the answers so far would leave it.
export const usePlanReview = ({ active, now, typed }: PlanReviewInput) => {
  const { t } = useTranslation();
  const { ledger, month } = active;
  const { currency } = ledger.plan;
  const savings = listGroups(month)
    .filter((group) => 'savings' === group.id)
    .flatMap((group) => group.items)
    .map((item) => item.allocation);
  const toMinor = (value: string) =>
    toMinorUnits(amountOrZero(value), currency);
  const amounts = Object.fromEntries(
    savings
      .filter((saving) => saving.id in typed)
      .map((saving) => [saving.id, toMinor(typed[saving.id])]),
  );
  const withoutSavings = Object.fromEntries(
    savings.map((saving) => [saving.id, 0]),
  );
  const values: Record<string, string> = {
    [FIRST_SAVINGS]: '0',
    ...Object.fromEntries(
      savings.map((saving) => [
        saving.id,
        wholeInput(fromMinorUnits(saving.amount_minor, currency), currency),
      ]),
    ),
    ...typed,
  };
  const input = { ledger, now, t };

  return {
    ...buildPlanReview({
      ...input,
      amounts,
      firstSavings: toMinor(values[FIRST_SAVINGS]),
    }),
    savings,
    values,
    income: month.incomeReceived + month.incomeExpected,
    isSavingsValid: Object.values(typed).every(isAmountOrEmpty),
    leftAfterBills: buildPlanReview({
      ...input,
      amounts: withoutSavings,
      firstSavings: 0,
    }).month.toSpend.total,
    usual: usualSpending({ ...ledger, currency, now }),
  };
};
