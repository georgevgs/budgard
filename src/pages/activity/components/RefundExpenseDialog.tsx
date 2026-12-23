import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import type { TranslateFunction } from '@/constants/translate';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';
import { CurrencyInput } from '@/common/ui/currency-input';
import { DatePickerField } from '@/common/ui/date-picker-field';
import { Label } from '@/common/ui/label';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { useRefundDialog } from '@/pages/activity/hooks/useRefundDialog';
import { formatCurrency } from '@/constants/utils';
import type { Expense } from '@/types/Expense';
import SheetHandle from '@/common/components/common/SheetHandle/SheetHandle';
import { SHEET_BUTTON } from '@/constants/sheetButton';

type RefundExpenseDialogProps = {
  expense: Expense;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Records a refund as a negative expense in the same category, so spending
// totals, budgets and analytics all net out without special cases. The row
// carries refunded_expense_id, which is both the audit trail back to the
// charge and what makes "how much is still refundable" answerable.
export const RefundExpenseDialog = ({
  expense,
  open,
  onOpenChange,
}: RefundExpenseDialogProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const dateLocale = useDateLocale();
  const refund = useRefundDialog({ expense, onOpenChange });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]" onOpenChange={onOpenChange}>
        <SheetHandle />
        <DialogHeader data-draggable-area className="sm:pr-10">
          <DialogTitle className="text-xl">
            {t('expenses.refund.title')}
          </DialogTitle>
          <DialogDescription>
            {t('expenses.refund.description', {
              description: expense.description,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1">
          <div className="space-y-1.5">
            <Label className="text-sm">
              {t('expenses.refund.amountLabel')}
            </Label>
            <CurrencyInput
              currency={defaultCurrency}
              value={refund.amount}
              onChange={refund.setAmount}
              placeholder="0,00"
            />
            {renderRefundableHint(
              refund.alreadyRefunded,
              refund.refundable,
              defaultCurrency,
              t,
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm">{t('expenses.refund.dateLabel')}</Label>
            <DatePickerField
              className="h-auto min-h-10 px-3 whitespace-normal"
              value={refund.date}
              onChange={(next) => {
                if (next) {
                  refund.setDate(next);
                }
              }}
              placeholder={t('expenses.pickDate')}
              locale={dateLocale}
            />
          </div>
        </div>

        <div className="-mx-6 flex shrink-0 flex-wrap gap-3 border-t border-border/50 px-6 pt-4 sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            className={SHEET_BUTTON}
            onClick={() => onOpenChange(false)}
            disabled={refund.isSaving}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            className={SHEET_BUTTON}
            onClick={refund.confirm}
            disabled={!refund.canConfirm}
          >
            {t('expenses.refund.confirm')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// Only shown once part of the charge has already come back — otherwise the
// refundable amount is just the charge, and saying so is noise.
const renderRefundableHint = (
  alreadyRefunded: number,
  refundable: number,
  currency: string,
  t: TranslateFunction,
) => {
  if (alreadyRefunded <= 0) {
    return null;
  }

  return (
    <p className="text-xs text-muted-foreground">
      {t('expenses.refund.remaining', {
        refunded: formatCurrency(alreadyRefunded, currency),
        remaining: formatCurrency(refundable, currency),
      })}
    </p>
  );
};
