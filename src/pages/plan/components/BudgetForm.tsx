import { useTranslation } from 'react-i18next';
import type { UseFormRegister } from 'react-hook-form';
import { useBudgetForm } from '@/pages/plan/hooks/useBudgetForm';
import type { BudgetFormData } from '@/pages/plan/validations';
import { formatCurrency } from '@/constants/utils';
import { getCurrencySymbol } from '@/constants/currencies';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import { Button } from '@/common/ui/button';
import { Input } from '@/common/ui/input';
import { Label } from '@/common/ui/label';
import type { TranslateFunction } from '@/constants/translate';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';

type BudgetFormProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (amount: number) => Promise<void>;
  currentBudget: number | null;
  currencyCode?: string;
};

export const BudgetForm = ({
  isOpen,
  onClose,
  onSubmit,
  currentBudget,
  currencyCode = 'EUR',
}: BudgetFormProps) => {
  const { t } = useTranslation();
  const form = useBudgetForm({ isOpen, currentBudget, onSubmit, onClose });
  const isEditing = currentBudget !== null;

  const handleOpenChange = (open: boolean) => {
    if (open) {
      return;
    }

    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-[400px] p-0 gap-0"
        onOpenChange={handleOpenChange}
      >
        <div
          className="flex justify-center pt-3 pb-2 sm:hidden"
          data-drag-handle
        >
          <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full" />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 sm:px-6 sm:pb-6 sm:pt-6">
          <DialogHeader className="px-10 pt-2 pb-7 sm:pl-0" data-draggable-area>
            <DialogTitle className="text-xl">
              <BudgetFormTitle isEditing={isEditing} />
            </DialogTitle>
            <DialogDescription>
              {renderDescription(isEditing, currentBudget, currencyCode, t)}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.submit} className="space-y-7">
            {renderAmountField(form, currencyCode, t)}

            <div className="flex flex-wrap gap-3 sm:justify-end">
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
                disabled={form.isSubmitting || false === form.isValid}
                className={SHEET_BUTTON}
              >
                {renderSubmitContent(form.isSubmitting, isEditing, t)}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
};
const SHEET_BUTTON =
  'h-auto min-h-12 min-w-fit flex-[1_1_8rem] rounded-[1.5rem] py-2 leading-snug whitespace-normal sm:min-h-10 sm:flex-none';

type BudgetFormApi = {
  register: UseFormRegister<BudgetFormData>;
  handleAmountChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  errorMessage: string | undefined;
};

const renderAmountField = (
  form: BudgetFormApi,
  currencyCode: string,
  t: TranslateFunction,
) => (
  <div className="space-y-2">
    <Label htmlFor="budget-amount">{t('budget.amountLabel')}</Label>
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
        {getCurrencySymbol(currencyCode)}
      </span>
      <Input
        id="budget-amount"
        {...form.register('amount')}
        onChange={form.handleAmountChange}
        placeholder={t('budget.amountPlaceholder')}
        aria-label={t('budget.amountAriaLabel')}
        className="pl-8"
        autoComplete="off"
      />
    </div>
    {renderAmountError(form.errorMessage)}
  </div>
);

const BudgetFormTitle = ({ isEditing }: { isEditing: boolean }) => {
  const { t } = useTranslation();

  if (isEditing) {
    return <>{t('budget.editBudget')}</>;
  } else {
    return <>{t('budget.setBudget')}</>;
  }
};

const renderDescription = (
  isEditing: boolean,
  currentBudget: number | null,
  currencyCode: string,
  t: TranslateFunction,
) => {
  if (isEditing && currentBudget !== null) {
    return t('budget.updateDescription', {
      amount: formatCurrency(currentBudget, currencyCode),
    });
  }

  return t('budget.setDescription');
};

const renderAmountError = (message: string | undefined) => {
  if (!message) {
    return null;
  }

  return <p className="text-sm text-destructive-ink">{message}</p>;
};

const renderSubmitContent = (
  isSubmitting: boolean,
  isEditing: boolean,
  t: TranslateFunction,
) => {
  if (isSubmitting) {
    return (
      <>
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('common.saving')}
      </>
    );
  }

  if (isEditing) {
    return t('budget.updateButton');
  }

  return t('budget.setButton');
};
