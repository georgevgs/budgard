import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/common/components/common/PageHeader';
import { useAllocationOps } from '@/common/hooks/dataOps/useAllocationOps';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import AllocationGroups from '@/pages/plan/components/AllocationGroups/AllocationGroups';
import ComingUp from '@/pages/plan/components/ComingUp/ComingUp';
import type { SumLine } from '@/pages/plan/components/MonthSum/MonthSum';
import PlanLead from '@/pages/plan/components/PlanLead/PlanLead';
import PlanSheet, {
  type SheetView,
} from '@/pages/plan/components/PlanSheet/PlanSheet';
import PlanSettings from '@/pages/plan/components/PlanSettings/PlanSettings';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import { toAmountSave } from '@/pages/plan/utils/allocationForm';
import {
  groupHeadingId,
  listGroups,
  nextStepFor,
  type PlanGroup,
  type PlanGroupId,
} from '@/pages/plan/utils/planGroups';
import type { PlanAllocation } from '@/types/BudgetPlan';

type FullPlanProps = {
  active: ActivePlan;
  now: Date;
};

const FullPlan = ({ active, now }: FullPlanProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { ledger, month } = active;
  const { handleAllocationSave } = useAllocationOps();
  const format = usePlanFormat(ledger.plan.currency);
  const [isSheetOpen, setSheetOpen] = useState(false);
  const [view, setView] = useState<SheetView>({
    kind: 'add',
    group: 'savings',
  });
  const groups = listGroups(month);
  const open = (next: SheetView) => {
    setView(next);
    setSheetOpen(true);
  };
  const edit = (allocation: PlanAllocation) =>
    open({ kind: 'amount', allocation });
  const add = (group: PlanGroupId) => open({ kind: 'add', group });
  const editLine = (line: SumLine) => {
    if ('income' === line) {
      void navigate('/recurring?mode=income', { viewTransition: true });
    } else if (groups.some((group) => line === group.id && isFilled(group))) {
      showGroup(line);
    } else {
      add(line);
    }
  };

  return (
    <div className="page-shell">
      <PageHeader
        title={t('plan.title')}
        action={<PlanSettings ledger={ledger} now={now} />}
      />
      <PlanLead
        month={month}
        step={nextStepFor(month, now)}
        format={format}
        onEdit={editLine}
        onLower={edit}
      />
      <AllocationGroups
        ledger={ledger}
        groups={groups}
        unlimited={month.unassigned}
        toSpend={month.toSpend.total}
        now={now}
        format={format}
        onSelect={edit}
        onAdd={add}
        onAmountChange={(allocation, amount) =>
          void handleAllocationSave(
            toAmountSave(allocation, amount, ledger),
          ).catch(() => undefined)
        }
      />
      <ComingUp ledger={ledger} now={now} />
      <PlanSheet
        isOpen={isSheetOpen}
        view={view}
        ledger={ledger}
        month={month}
        now={now}
        onViewChange={setView}
        onClose={() => setSheetOpen(false)}
      />
    </div>
  );
};

export default FullPlan;

const isFilled = (group: PlanGroup): boolean => 0 < group.items.length;

const showGroup = (id: PlanGroupId) => {
  const heading = document.getElementById(groupHeadingId(id));
  if (null !== heading) {
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
};
