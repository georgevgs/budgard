import { Dialog, DialogContent } from '@/common/ui/dialog';
import type { PlanLedger, PlanMonth } from '@/constants/budgetPlan';
import type { AllocationFormData } from '@/pages/plan/allocationValidations';
import AddPicker from '@/pages/plan/components/AddPicker/AddPicker';
import AllocationForm from '@/pages/plan/components/AllocationForm/AllocationForm';
import AmountForm from '@/pages/plan/components/AmountForm/AmountForm';
import { initialValues } from '@/pages/plan/utils/allocationForm';
import type { PlanGroupId } from '@/pages/plan/utils/planGroups';
import type { PlanAllocation } from '@/types/BudgetPlan';

export type SheetView =
  | { kind: 'amount'; allocation: PlanAllocation }
  | { kind: 'add'; group: PlanGroupId }
  | {
      kind: 'details';
      allocation: PlanAllocation | null;
      values: AllocationFormData;
      isChanged: boolean;
    };

type PlanSheetProps = {
  isOpen: boolean;
  view: SheetView;
  ledger: PlanLedger;
  month: PlanMonth;
  now: Date;
  onViewChange: (view: SheetView) => void;
  onClose: () => void;
};

// One sheet for every edit of the plan. Going one step further swaps what it
// holds, it never opens a second one.
const PlanSheet = (props: PlanSheetProps) => {
  const handleOpenChange = (isOpen: boolean) => {
    if (false === isOpen) {
      props.onClose();
    }
  };

  return (
    <Dialog open={props.isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="gap-0 p-0 sm:max-w-[480px]"
        onOpenChange={handleOpenChange}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <SheetContent {...props} />
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PlanSheet;

const SheetContent = ({
  view,
  ledger,
  month,
  now,
  onViewChange,
  onClose,
}: PlanSheetProps) => {
  if ('amount' === view.kind) {
    const { allocation } = view;

    return (
      <AmountForm
        allocation={allocation}
        ledger={ledger}
        month={month}
        now={now}
        onDetails={(amount, isChanged) =>
          onViewChange({
            kind: 'details',
            allocation,
            isChanged,
            values: {
              ...initialValues(allocation, ledger, allocation.kind),
              amount,
            },
          })
        }
        onClose={onClose}
      />
    );
  } else if ('add' === view.kind) {
    return (
      <AddPicker
        group={view.group}
        ledger={ledger}
        month={month}
        now={now}
        onAsk={(values) =>
          onViewChange({
            kind: 'details',
            allocation: null,
            values,
            isChanged: false,
          })
        }
        onClose={onClose}
      />
    );
  } else {
    return (
      <AllocationForm
        allocation={view.allocation}
        values={view.values}
        isChanged={view.isChanged}
        ledger={ledger}
        month={month}
        onClose={onClose}
      />
    );
  }
};
