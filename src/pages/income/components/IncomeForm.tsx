import { useTranslation } from 'react-i18next';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useDialogDirty } from '@/common/hooks/useDialogDirty';
import type { TranslateFunction } from '@/constants/translate';
import {
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from '@/common/ui/dialog';
import { Button } from '@/common/ui/button';
import { CategoryManager } from '@/common/components/categories/CategoryManager';
import { Form } from '@/common/ui/form';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useCurrencyConversionCore } from '@/common/hooks/currency/useCurrencyConversionCore';
import { useIncomeCategoryPicker } from '@/pages/income/hooks/useIncomeCategoryPicker';
import { useIncomeSubmit } from '@/pages/income/hooks/useIncomeSubmit';
import { incomeSchema, type IncomeFormData } from '@/pages/income/validations';
import type { Expense } from '@/types/Expense';
import { IncomeAmountField } from '@/pages/income/components/IncomeAmountField';
import { IncomeDescriptionField } from '@/pages/income/components/IncomeDescriptionField';
import { IncomeCategoryField } from '@/pages/income/components/IncomeCategoryField';
import { IncomeDateField } from '@/pages/income/components/IncomeDateField';
import {
  getInitialAmount,
  getInitialDate,
  renderFormTitle,
  renderSaveButtonLabel,
} from '@/pages/income/utils/incomeFormHelpers';

type IncomeFormProps = {
  income?: Expense;
  onClose: (savedIncome?: Expense) => void;
};

export const IncomeForm = ({ income, onClose }: IncomeFormProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const dateLocale = useDateLocale();

  const form = useForm<IncomeFormData>({
    resolver: zodResolver(incomeSchema),
    mode: 'onTouched',
    defaultValues: {
      amount: getInitialAmount(income, defaultCurrency),
      description: income?.description || '',
      category_id: income?.category_id || 'none',
      date: getInitialDate(income),
    },
  });

  useDialogDirty(form.formState.isDirty);

  const watchedAmount = useWatch({ control: form.control, name: 'amount' });
  const watchedDate = useWatch({ control: form.control, name: 'date' });
  const conversion = useCurrencyConversionCore(
    watchedAmount,
    watchedDate,
    getOriginalCurrencyOrNull(income),
  );
  const picker = useIncomeCategoryPicker(form);
  const { isSubmitting, handleSubmit } = useIncomeSubmit({
    income,
    conversion,
    onClose,
  });

  if (picker.isManagerOpen) {
    return (
      <CategoryManager
        categoryType="income"
        onBack={() => picker.setIsManagerOpen(false)}
      />
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Mobile drag handle */}
      <div className="flex justify-center pt-3 pb-2 sm:hidden" data-drag-handle>
        <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full" />
      </div>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((values) => handleSubmit(values))}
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
              <DialogTitle className="text-xl">
                {renderFormTitle(Boolean(income), t)}
              </DialogTitle>
              <DialogDescription>
                {t('income.formDescription')}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 pb-6">
              <IncomeAmountField form={form} conversion={conversion} />
              <IncomeDescriptionField form={form} />
              <IncomeCategoryField form={form} picker={picker} />
              <IncomeDateField form={form} dateLocale={dateLocale} />
            </div>
          </div>

          {renderActions(isSubmitting, form.formState.isValid, onClose, t)}
        </form>
      </Form>
    </div>
  );
};

const renderActions = (
  isSubmitting: boolean,
  isValid: boolean,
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
      disabled={isSubmitting || !isValid}
      className={SHEET_BUTTON}
    >
      {renderSaveButtonLabel(isSubmitting, t)}
    </Button>
  </div>
);

const SHEET_BUTTON =
  'h-auto min-h-12 min-w-fit flex-[1_1_8rem] rounded-[1.5rem] py-2 leading-snug whitespace-normal sm:min-h-10 sm:flex-none';

const getOriginalCurrencyOrNull = (income: Expense | undefined) => {
  if (undefined === income) {
    return null;
  }

  return income.original_currency ?? null;
};
