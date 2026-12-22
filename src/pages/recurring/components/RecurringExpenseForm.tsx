import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useDialogDirty } from '@/common/hooks/useDialogDirty';
import { parseISO } from 'date-fns';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import type { TranslateFunction } from '@/constants/translate';
import {
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from '@/common/ui/dialog';
import { Button } from '@/common/ui/button';
import { Form } from '@/common/ui/form';
import { RecurringExpenseFields } from '@/pages/recurring/components/RecurringExpenseFields';
import { RecurringScheduleFields } from '@/pages/recurring/components/RecurringScheduleFields';
import RecurringPlanFields from '@/pages/recurring/components/RecurringPlanFields/RecurringPlanFields';
import { linksOf } from '@/constants/planLinks';
import { isOneOff } from '@/constants/recurring';
import { useAuth } from '@/common/contexts/AuthContext';
import { amountToInput } from '@/constants/utils';
import {
  recurringExpenseSchema,
  type RecurringExpenseFormData,
} from '@/pages/recurring/validations';
import type { RecurringExpense } from '@/types/RecurringExpense';
import type { Category } from '@/types/Category';
import { useTranslation } from 'react-i18next';

type RecurringExpenseFormProps = {
  expense?: RecurringExpense;
  categories: Category[];
  type?: 'expense' | 'income';
  onSubmit: (values: RecurringExpenseFormData) => Promise<void>;
  onClose: () => void;
};

export const RecurringExpenseForm = ({
  expense,
  categories,
  type = 'expense',
  onSubmit,
  onClose,
}: RecurringExpenseFormProps) => {
  const { session } = useAuth();
  const { t } = useTranslation();

  const form = useForm<RecurringExpenseFormData>({
    resolver: zodResolver(recurringExpenseSchema),
    mode: 'onTouched',
    defaultValues: {
      amount: resolveAmountDefault(expense),
      description: expense?.description ?? '',
      category_id: expense?.category_id ?? 'none',
      frequency: resolveFrequency(expense),
      interval_count: resolveInterval(expense),
      ...linksOf(expense),
      start_date: resolveStartDate(expense),
      end_date: resolveEndDate(expense),
    },
  });

  useDialogDirty(form.formState.isDirty);

  const handleSubmit = async (values: RecurringExpenseFormData) => {
    if (!session?.user?.id) {
      return;
    }
    await onSubmit(values);
  };

  const isIncome = type === 'income';
  const formTitle = getFormTitle(Boolean(expense), isIncome, t);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex justify-center pt-3 pb-2 sm:hidden" data-drag-handle>
        <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full" />
      </div>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div
            className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6"
            style={{ touchAction: 'pan-y' }}
          >
            <DialogHeader
              className="px-10 pt-2 pb-7 sm:pl-0"
              data-draggable-area
            >
              <DialogTitle className="text-xl">{formTitle}</DialogTitle>
              <DialogDescription>
                {t('recurring.formDescription')}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 pb-6">
              <RecurringExpenseFields form={form} categories={categories} />

              <RecurringScheduleFields
                form={form}
                isEditing={Boolean(expense)}
                isIncome={isIncome}
              />
              <RecurringPlanFields form={form} isVisible={false === isIncome} />
            </div>
          </div>

          {renderActions(
            form.formState.isSubmitting,
            form.formState.isValid,
            Boolean(expense),
            onClose,
            t,
          )}
        </form>
      </Form>
    </div>
  );
};
const renderActions = (
  isSubmitting: boolean,
  isValid: boolean,
  isEditing: boolean,
  onClose: () => void,
  t: TranslateFunction,
) => (
  <div className="flex shrink-0 flex-wrap gap-3 border-t border-border/50 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:justify-end sm:px-6 sm:pb-3">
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
      disabled={isSubmitting || false === isValid}
      className={SHEET_BUTTON}
    >
      {renderSubmitLabel(isSubmitting, isEditing, t)}
    </Button>
  </div>
);

const SHEET_BUTTON =
  'h-auto min-h-12 min-w-fit flex-[1_1_8rem] rounded-[1.5rem] py-2 leading-snug whitespace-normal sm:min-h-10 sm:flex-none';

const getFormTitle = (
  isEditing: boolean,
  isIncome: boolean,
  t: TranslateFunction,
): string => {
  if (isEditing && isIncome) {
    return t('recurring.formTitle.editIncome');
  } else if (isEditing) {
    return t('recurring.formTitle.editExpense');
  } else if (isIncome) {
    return t('recurring.formTitle.addIncome');
  } else {
    return t('recurring.formTitle.addExpense');
  }
};

const resolveAmountDefault = (
  expense: RecurringExpense | undefined,
): string => {
  if (expense) {
    return amountToInput(expense.amount);
  }

  return '';
};

const resolveFrequency = (
  expense: RecurringExpense | undefined,
): RecurringExpenseFormData['frequency'] => {
  if (undefined === expense) {
    return 'monthly';
  } else if (isOneOff(expense)) {
    return 'once';
  } else {
    return expense.frequency;
  }
};

const resolveInterval = (expense: RecurringExpense | undefined): number => {
  if (undefined === expense) {
    return 1;
  } else {
    return expense.interval_count ?? 1;
  }
};

const resolveStartDate = (expense: RecurringExpense | undefined): Date => {
  if (expense) {
    return parseISO(expense.start_date);
  }

  return new Date();
};

const resolveEndDate = (
  expense: RecurringExpense | undefined,
): Date | undefined => {
  if (expense?.end_date) {
    return parseISO(expense.end_date);
  }

  return undefined;
};

const renderSubmitLabel = (
  isSubmitting: boolean,
  isEditing: boolean,
  t: TranslateFunction,
): ReactNode => {
  if (isSubmitting) {
    return (
      <>
        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        {t('common.saving')}
      </>
    );
  }

  if (isEditing) {
    return t('recurring.update');
  }

  return t('recurring.create');
};
