import { useTranslation } from 'react-i18next';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { CurrencyInput } from '@/common/ui/currency-input';
import LeftToSpend from '@/pages/plan/components/LeftToSpend/LeftToSpend';
import SavingsStep from '@/pages/plan/components/SavingsStep/SavingsStep';
import {
  FIRST_SAVINGS,
  type usePlanReview,
} from '@/pages/plan/hooks/usePlanReview';
import type { PlanAllocation } from '@/types/BudgetPlan';

type ReviewSavingsProps = {
  review: ReturnType<typeof usePlanReview>;
  currency: string;
  format: PlanFormat;
  onChange: (id: string, value: string) => void;
};

// One monthly amount is asked the way the setup asks it. A plan that saves for
// several things has a field for each.
const ReviewSavings = ({
  review,
  currency,
  format,
  onChange,
}: ReviewSavingsProps) => {
  const { savings, values, income, usual } = review;
  const left = review.month.toSpend.total;
  const singleId = singleIdOrNull(savings);

  if (null === singleId) {
    return (
      <>
        <ul className="-mt-2.5">
          {savings.map((saving) => (
            <SavingField
              key={saving.id}
              saving={saving}
              value={values[saving.id]}
              currency={currency}
              onChange={(value) => onChange(saving.id, value)}
            />
          ))}
        </ul>
        <LeftToSpend left={left} usual={usual} format={format} />
      </>
    );
  } else {
    return (
      <SavingsStep
        value={values[singleId]}
        income={income}
        left={left}
        usual={usual}
        currency={currency}
        format={format}
        onChange={(value) => onChange(singleId, value)}
      />
    );
  }
};

export default ReviewSavings;

const singleIdOrNull = (savings: PlanAllocation[]): string | null => {
  if (0 === savings.length) {
    return FIRST_SAVINGS;
  } else if (1 === savings.length && 'monthly' === savings[0].cadence) {
    return savings[0].id;
  } else {
    return null;
  }
};

const SavingField = ({
  saving,
  value,
  currency,
  onChange,
}: {
  saving: PlanAllocation;
  value: string;
  currency: string;
  onChange: (value: string) => void;
}) => {
  const { t } = useTranslation();

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
      <span className="min-w-0 flex-[1_1_7rem]">
        <span className="block text-[0.9375rem] font-semibold">
          {saving.name}
        </span>
        <span className="block text-xs text-muted-foreground">
          {t(`fullPlan.amount.${saving.cadence}`)}
        </span>
      </span>
      <CurrencyInput
        aria-label={t('fullPlan.review.each', { name: saving.name })}
        currency={currency}
        value={value}
        onChange={onChange}
        placeholder={t('common.amountZero')}
        autoComplete="off"
        wrapperClassName="ml-auto w-[8rem] max-w-full"
        className="h-auto min-h-11 text-right font-[650] tabular-nums"
      />
    </li>
  );
};
