import { useTranslation } from 'react-i18next';
import { useQuickAdd } from '@/common/contexts/QuickAddContext';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { useTodayAllowanceOrNull } from '@/common/hooks/useTodayAllowance';
import { formatCurrency } from '@/constants/utils';
import type { TranslateFunction } from '@/constants/translate';

type QuickAddImpactProps = {
  /** The amount being typed, in currency units. */
  amount: number;
  currency: string;
};

// What this expense does to today, while it is being typed: what is left of
// today's allowance after it, or how far past it it goes. Stated in words on a
// grey chip, never in a warning colour. Not a live region, the amount above
// already announces each keypress and this would double it.
const QuickAddImpact = ({ amount, currency }: QuickAddImpactProps) => {
  const { t } = useTranslation();
  const { optimisticExpenses } = useQuickAdd();
  const now = useCurrentDate();
  const today = useTodayAllowanceOrNull(optimisticExpenses, now);

  if (null === today) {
    return null;
  }

  return (
    <p className="mx-auto -mt-1 mb-3 flex h-[30px] w-fit max-w-full items-center rounded-full bg-secondary px-3 text-[0.8125rem] font-semibold text-secondary-foreground">
      <span className="truncate">
        {describeImpact(
          today.allowance - today.spentToday - amount,
          currency,
          t,
        )}
      </span>
    </p>
  );
};

export default QuickAddImpact;

const describeImpact = (
  left: number,
  currency: string,
  t: TranslateFunction,
): string => {
  if (0 <= left) {
    return t('expenses.quickAdd.impactLeft', {
      amount: formatCurrency(left, currency),
    });
  } else {
    return t('expenses.quickAdd.impactOver', {
      amount: formatCurrency(Math.abs(left), currency),
    });
  }
};
