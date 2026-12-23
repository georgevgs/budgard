import { useId } from 'react';
import { format as formatDate } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { CurrencyInput } from '@/common/ui/currency-input';
import { Label } from '@/common/ui/label';
import type { PlanIncome } from '@/constants/budgetPlan';
import { parseIsoDate } from '@/constants/dates';
import AddRecurring from '@/pages/plan/components/AddRecurring/AddRecurring';
import StepRow from '@/pages/plan/components/StepRow/StepRow';
import StepTotal from '@/pages/plan/components/StepTotal/StepTotal';

type IncomeStepProps = {
  /** No income is known at all, so the amount is asked for. */
  isMissing: boolean;
  typed: string;
  incomes: PlanIncome[];
  total: number;
  currency: string;
  format: PlanFormat;
  onType: (value: string) => void;
};

const IncomeStep = ({
  isMissing,
  typed,
  incomes,
  total,
  currency,
  format,
  onType,
}: IncomeStepProps) => {
  const { t } = useTranslation();

  if (isMissing) {
    return <IncomeQuestion typed={typed} currency={currency} onType={onType} />;
  } else {
    return (
      <>
        <IncomeRows incomes={incomes} format={format} />
        <AddRecurring mode="income" label={t('fullPlan.start.addIncome')} />
        <StepTotal
          label={t('fullPlan.start.incomeTotal')}
          amount={format(total)}
        />
      </>
    );
  }
};

export default IncomeStep;

const IncomeQuestion = ({
  typed,
  currency,
  onType,
}: Pick<IncomeStepProps, 'typed' | 'currency' | 'onType'>) => {
  const { t } = useTranslation();
  const fieldId = useId();

  return (
    <div className="space-y-2">
      <Label htmlFor={fieldId}>{t('fullPlan.start.ask')}</Label>
      <CurrencyInput
        id={fieldId}
        aria-describedby={`${fieldId}-note`}
        currency={currency}
        value={typed}
        onChange={onType}
        placeholder={t('common.amountZero')}
        autoComplete="off"
      />
      <p id={`${fieldId}-note`} className="text-xs text-muted-foreground">
        {t('fullPlan.start.askNote')}
      </p>
    </div>
  );
};

const IncomeRows = ({
  incomes,
  format,
}: Pick<IncomeStepProps, 'incomes' | 'format'>) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();

  if (0 < incomes.length) {
    return (
      <ul className="-mt-2.5">
        {incomes.map((income) => (
          <StepRow
            key={income.key}
            name={income.description}
            note={formatDate(parseIsoDate(income.date), 'd MMMM', {
              locale: dateLocale,
            })}
            amount={format(income.amount)}
          />
        ))}
      </ul>
    );
  } else {
    return (
      <p className="text-sm text-muted-foreground">
        {t('fullPlan.start.incomeLater')}
      </p>
    );
  }
};
