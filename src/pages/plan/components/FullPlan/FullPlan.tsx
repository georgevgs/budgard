import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import AllocationDialog from '@/pages/plan/components/AllocationDialog/AllocationDialog';
import AllocationGroups from '@/pages/plan/components/AllocationGroups/AllocationGroups';
import PeriodToggle from '@/pages/plan/components/PeriodToggle/PeriodToggle';
import { PlanOverviewCard } from '@/pages/plan/components/PlanOverviewCard';
import UnallocatedCard from '@/pages/plan/components/UnallocatedCard/UnallocatedCard';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import { countPaydaySteps } from '@/pages/plan/utils/payday';
import type { PlanAllocation } from '@/types/BudgetPlan';

type FullPlanProps = {
  active: ActivePlan;
  now: Date;
};

type Editing = { isOpen: boolean; allocation: PlanAllocation | null };

const FullPlan = ({ active, now }: FullPlanProps) => {
  const { t } = useTranslation();
  const { ledger, month } = active;
  const { handlePlanUpdate } = usePlanOps();
  const format = usePlanFormat(ledger.plan.currency);
  const [editing, setEditing] = useState<Editing>({
    isOpen: false,
    allocation: null,
  });
  const steps = countPaydaySteps(month);

  return (
    <>
      <UnallocatedCard month={month} format={format} />
      <div className="surface-card-flush mt-3">
        <PlanOverviewCard
          title={t('fullPlan.payday.title')}
          description={t('fullPlan.payday.progress', steps)}
          value={null}
          setupLabel=""
          path="/plan/payday"
          emoji="💶"
        />
      </div>
      <AllocationGroups
        ledger={ledger}
        month={month}
        now={now}
        format={format}
        onSelect={(allocation) => setEditing({ isOpen: true, allocation })}
      />
      <Button
        type="button"
        variant="secondary"
        className="mt-4 h-auto min-h-12 w-full rounded-[1.5rem] whitespace-normal"
        onClick={() => setEditing({ isOpen: true, allocation: null })}
      >
        {t('fullPlan.add')}
      </Button>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="min-w-0 flex-[1_1_8rem] type-heading">
          {t('fullPlan.allowance')}
        </h2>
        <PeriodToggle
          label={t('fullPlan.allowance')}
          value={ledger.plan.allowance_period}
          onChange={(period) =>
            void handlePlanUpdate({ allowance_period: period }).catch(
              () => undefined,
            )
          }
        />
      </div>
      <AllocationDialog
        isOpen={editing.isOpen}
        allocation={editing.allocation}
        ledger={ledger}
        month={month}
        onClose={() => setEditing({ ...editing, isOpen: false })}
      />
    </>
  );
};

export default FullPlan;
