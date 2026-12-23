import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { isLimit } from '@/constants/budgetPlan';
import type { TranslateFunction } from '@/constants/translate';
import type { AllocationKind } from '@/types/BudgetPlan';

// What an amount does to the month: a limit sits inside what there is to
// spend, anything else changes it.
export const toSpendText = (
  kind: AllocationKind,
  toSpend: number,
  format: PlanFormat,
  t: TranslateFunction,
): string => {
  if (0 > toSpend) {
    return t('fullPlan.amount.over', { amount: format(-toSpend) });
  } else if (isLimit(kind)) {
    return t('fullPlan.amount.inside', { amount: format(toSpend) });
  } else {
    return t('fullPlan.amount.toSpend', { amount: format(toSpend) });
  }
};
