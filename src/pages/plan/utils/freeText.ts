import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import type { TranslateFunction } from '@/constants/translate';

export const freeText = (
  free: number,
  format: PlanFormat,
  t: TranslateFunction,
): string => {
  if (0 < free) {
    return t('fullPlan.amount.free', { amount: format(free) });
  } else if (0 > free) {
    return t('fullPlan.amount.over', { amount: format(-free) });
  } else {
    return t('fullPlan.lead.done');
  }
};
