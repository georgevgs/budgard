import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useAllocationOps } from '@/common/hooks/dataOps/useAllocationOps';
import { useDialogDirty } from '@/common/hooks/useDialogDirty';
import { Button } from '@/common/ui/button';
import {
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
import SaveFooter from '@/pages/plan/components/SaveFooter/SaveFooter';
import SheetFrame from '@/pages/plan/components/SheetFrame/SheetFrame';
import SavingFields from '@/pages/plan/components/SavingFields/SavingFields';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import { toAllocationSave } from '@/pages/plan/utils/allocationForm';
import { toSpendText } from '@/pages/plan/utils/toSpendText';
import type { PlanAllocation } from '@/types/BudgetPlan';

type AllocationFormProps = {
  allocation: PlanAllocation | null;
  /** What the form opens with. */
  values: AllocationFormData;
  /** The values already differ from what is saved. */
  isChanged: boolean;
  ledger: PlanLedger;
  month: PlanMonth;
  onClose: () => void;
};

const AllocationForm = ({
  allocation,
  values: defaultValues,
  isChanged,
  ledger,
  month,
  onClose,
}: AllocationFormProps) => {
  const { t } = useTranslation();
  const format = usePlanFormat(ledger.plan.currency);
  const { handleAllocationSave, handleAllocationArchive } = useAllocationOps();
  const form = useForm<AllocationFormData>({
    resolver: zodResolver(allocationSchema),
    mode: 'onTouched',
    defaultValues,
  });
  const kind = useWatch({ control: form.control, name: 'kind' });

  useDialogDirty(isChanged || form.formState.isDirty);

  // The row changes at once. A failure puts it back, and its toast retries
  // with what was typed.
  const submit = form.handleSubmit((values) => {
    void handleAllocationSave(
      toAllocationSave(values, allocation, ledger),
    ).catch(() => undefined);
    onClose();
  });

  return (
    <Form {...form}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <SheetFrame
          footer={
            <SaveFooter
              isDisabled={
                form.formState.isSubmitting ||
                form.formState.isSubmitSuccessful ||
                false === form.formState.isValid
              }
              onCancel={onClose}
            />
          }
        >
          <div className="space-y-6">
            <DialogHeader className="pt-2 sm:pr-10" data-draggable-area>
              <DialogTitle className="text-xl">
                {t(`fullPlan.form.title.${modeOf(allocation)}`)}
              </DialogTitle>
              <DialogDescription>
                {toSpendText(kind, month.toSpend.total, format, t)}
              </DialogDescription>
            </DialogHeader>
            <AllocationFields form={form} kind={kind} />
            <AllocationLinks form={form} ledger={ledger} />
            <SavingFields form={form} isVisible={carriesOver(kind)} />
            <ArchiveButton
              allocation={allocation}
              onArchive={(item) => {
                void handleAllocationArchive(item).catch(() => undefined);
                onClose();
              }}
            />
          </div>
        </SheetFrame>
      </form>
    </Form>
  );
};

export default AllocationForm;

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
