import { useTranslation } from 'react-i18next';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import type { PlanLedger } from '@/constants/budgetPlan';
import { billsPerMonth } from '@/constants/planBills';
import AddRecurring from '@/pages/plan/components/AddRecurring/AddRecurring';
import StepRow from '@/pages/plan/components/StepRow/StepRow';
import StepTotal from '@/pages/plan/components/StepTotal/StepTotal';
import { listGroups } from '@/pages/plan/utils/planGroups';
import { listLooseBills } from '@/pages/plan/utils/planReview';
import type { PlanAllocation } from '@/types/BudgetPlan';

type PlanBillsProps = {
  active: ActivePlan;
  /** What the bills leave of the income, the joining ones included. */
  left: number;
  format: PlanFormat;
};

// What the plan holds for bills, then the bills that would join it.
const PlanBills = ({ active, left, format }: PlanBillsProps) => {
  const { t } = useTranslation();
  const { ledger, month } = active;
  const { currency } = ledger.plan;
  const held = listGroups(month)
    .filter((group) => 'bills' === group.id)
    .flatMap((group) => group.items);
  const loose = listLooseBills(ledger);

  return (
    <>
      <Empty isVisible={0 === held.length + loose.length} />
      <ul className="-mt-2.5">
        {held.map(({ allocation, planned }) => (
          <StepRow
            key={allocation.id}
            name={allocation.name}
            note={namesOf(allocation, ledger)}
            amount={format(planned)}
          />
        ))}
        {loose.map((bill) => (
          <StepRow
            key={bill.id}
            name={bill.description}
            note={t('fullPlan.review.loose')}
            amount={format(billsPerMonth([bill], currency))}
          />
        ))}
      </ul>
      <AddRecurring mode="expense" label={t('fullPlan.start.addBill')} />
      <StepTotal
        label={t('fullPlan.start.leftAfterBills')}
        amount={format(left)}
      />
    </>
  );
};

export default PlanBills;

// Money saved up for one bill often carries that bill's name already.
const namesOf = (allocation: PlanAllocation, ledger: PlanLedger): string =>
  ledger.recurringExpenses
    .filter((bill) => bill.active && allocation.id === bill.allocation_id)
    .map((bill) => bill.description)
    .filter((name) => name !== allocation.name)
    .join(', ');

const Empty = ({ isVisible }: { isVisible: boolean }) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <p className="mb-2.5 text-sm text-muted-foreground">
        {t('fullPlan.start.noBills')}
      </p>
    );
  } else {
    return null;
  }
};
