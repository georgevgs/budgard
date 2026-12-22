import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useAllocationOps } from '@/common/hooks/dataOps/useAllocationOps';
import { useDialogDirty } from '@/common/hooks/useDialogDirty';
import { Button } from '@/common/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';
import { Form } from '@/common/ui/form';
import {
  carriesOver,
  type PlanLedger,
  type PlanMonth,
} from '@/constants/budgetPlan';
import {
  allocationSchema,
  type AllocationFormData,
} from '@/pages/plan/allocationValidations';
import AllocationFields from '@/pages/plan/components/AllocationFields/AllocationFields';
import AllocationLinks from '@/pages/plan/components/AllocationLinks/AllocationLinks';
import SavingFields from '@/pages/plan/components/SavingFields/SavingFields';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import {
  initialValues,
  toAllocationSave,
} from '@/pages/plan/utils/allocationForm';
import type { PlanAllocation } from '@/types/BudgetPlan';

type AllocationDialogProps = {
  isOpen: boolean;
  allocation: PlanAllocation | null;
  ledger: PlanLedger;
  month: PlanMonth;
  onClose: () => void;
};

const AllocationDialog = (props: AllocationDialogProps) => {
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
        <AllocationForm {...props} />
      </DialogContent>
    </Dialog>
  );
};

export default AllocationDialog;

const AllocationForm = ({
  allocation,
  ledger,
  month,
  onClose,
}: AllocationDialogProps) => {
  const { t } = useTranslation();
  const format = usePlanFormat(ledger.plan.currency);
  const { handleAllocationSave, handleAllocationArchive } = useAllocationOps();
  const form = useForm<AllocationFormData>({
    resolver: zodResolver(allocationSchema),
    mode: 'onTouched',
    defaultValues: initialValues(allocation, ledger),
  });
  const kind = useWatch({ control: form.control, name: 'kind' });

  useDialogDirty(form.formState.isDirty);

  // The runner has already said what went wrong, the sheet stays open with
  // what was typed.
  const submit = form.handleSubmit(async (values) => {
    try {
      await handleAllocationSave(toAllocationSave(values, allocation, ledger));
      onClose();
    } catch {
      form.clearErrors();
    }
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex justify-center pt-3 pb-2 sm:hidden" data-drag-handle>
        <div className="h-1.5 w-12 rounded-full bg-muted-foreground/20" />
      </div>
      <Form {...form}>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6">
            <DialogHeader className="pt-2 sm:pr-10" data-draggable-area>
              <DialogTitle className="text-xl">
                {t(`fullPlan.form.title.${modeOf(allocation)}`)}
              </DialogTitle>
              <DialogDescription>
                {t('fullPlan.form.unallocated', {
                  amount: format(month.unallocated),
                })}
              </DialogDescription>
            </DialogHeader>
            <AllocationFields form={form} kind={kind} />
            <AllocationLinks form={form} ledger={ledger} />
            <SavingFields form={form} isVisible={carriesOver(kind)} />
            <ArchiveButton
              allocation={allocation}
              onArchive={(item) => {
                void handleAllocationArchive(item)
                  .then(onClose)
                  .catch(() => undefined);
              }}
            />
          </div>
          <div className="flex shrink-0 flex-wrap gap-3 border-t border-border/50 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              className={SHEET_BUTTON}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={
                form.formState.isSubmitting || false === form.formState.isValid
              }
              className={SHEET_BUTTON}
            >
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
};

const SHEET_BUTTON =
  'h-auto min-h-12 min-w-fit flex-[1_1_8rem] rounded-[1.5rem] py-2 leading-snug whitespace-normal sm:min-h-10 sm:flex-none';

const modeOf = (allocation: PlanAllocation | null): 'add' | 'edit' => {
  if (null === allocation) {
    return 'add';
  } else {
    return 'edit';
  }
};

const ArchiveButton = ({
  allocation,
  onArchive,
}: {
  allocation: PlanAllocation | null;
  onArchive: (allocation: PlanAllocation) => void;
}) => {
  const { t } = useTranslation();

  if (null === allocation) {
    return null;
  } else {
    return (
      <div>
        <Button
          type="button"
          variant="ghost"
          className="h-auto min-h-11 px-0 whitespace-normal text-destructive-ink"
          onClick={() => onArchive(allocation)}
        >
          {t('fullPlan.form.remove')}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t('fullPlan.form.removeHint')}
        </p>
      </div>
    );
  }
};
