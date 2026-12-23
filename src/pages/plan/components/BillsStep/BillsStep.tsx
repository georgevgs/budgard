import { useTranslation } from 'react-i18next';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { toMinorUnits } from '@/constants/money';
import { billsPerMonth } from '@/constants/planBills';
import type { TranslateFunction } from '@/constants/translate';
import AddRecurring from '@/pages/plan/components/AddRecurring/AddRecurring';
import StepRow from '@/pages/plan/components/StepRow/StepRow';
import StepTotal from '@/pages/plan/components/StepTotal/StepTotal';
import type { RecurringExpense } from '@/types/RecurringExpense';

type BillsStepProps = {
  bills: RecurringExpense[];
  /** What the bills leave of the income. */
  left: number;
  currency: string;
  format: PlanFormat;
};

const BillsStep = ({ bills, left, currency, format }: BillsStepProps) => {
  const { t } = useTranslation();

  return (
    <>
      <BillRows bills={bills} currency={currency} format={format} />
      <AddRecurring mode="expense" label={t('fullPlan.start.addBill')} />
      <StepTotal
        label={t('fullPlan.start.leftAfterBills')}
        amount={format(left)}
      />
    </>
  );
};

export default BillsStep;

const BillRows = ({
  bills,
  currency,
  format,
}: Pick<BillsStepProps, 'bills' | 'currency' | 'format'>) => {
  const { t } = useTranslation();

  if (0 < bills.length) {
    return (
      <ul className="-mt-2.5">
        {bills.map((bill) => (
          <StepRow
            key={bill.id}
            name={bill.description}
            note={describeBill(bill, currency, format, t)}
            amount={format(billsPerMonth([bill], currency))}
          />
        ))}
      </ul>
    );
  } else {
    return (
      <p className="text-sm text-muted-foreground">
        {t('fullPlan.start.noBills')}
      </p>
    );
  }
};

// A bill that is not monthly counts with its share of a month.
const describeBill = (
  bill: RecurringExpense,
  currency: string,
  format: PlanFormat,
  t: TranslateFunction,
): string => {
  if ('monthly' === bill.frequency) {
    return t('fullPlan.start.monthlyBill');
  } else {
    return t('fullPlan.start.spreadBill', {
      amount: format(toMinorUnits(bill.amount, currency)),
    });
  }
};
