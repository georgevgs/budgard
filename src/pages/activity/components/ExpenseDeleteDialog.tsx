import { useTranslation } from 'react-i18next';
import type { TranslateFunction } from '@/constants/translate';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/ui/alert-dialog';
import type { Expense } from '@/types/Expense';
import { ALERT_CANCEL, ALERT_DESTRUCTIVE } from '@/constants/sheetButton';

type ExpenseDeleteDialogProps = {
  expense: Expense;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

export const ExpenseDeleteDialog = ({
  expense,
  open,
  onOpenChange,
  onConfirm,
}: ExpenseDeleteDialogProps) => {
  const { t } = useTranslation();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        className="sm:max-w-[425px]"
        onOpenChange={onOpenChange}
      >
        <AlertDialogHeader data-draggable-area>
          <AlertDialogTitle>{t('expenses.deleteTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {renderDeleteDescription(expense, t)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={ALERT_CANCEL}>
            {t('common.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className={ALERT_DESTRUCTIVE}>
            {t('common.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
const renderDeleteDescription = (expense: Expense, t: TranslateFunction) => {
  const confirmation = t('expenses.deleteConfirmation');
  const actionUndone = t('common.actionUndone');

  if (expense.recurring_expense_id) {
    return `${confirmation}${t('expenses.deleteRecurringNote')}${actionUndone}`;
  }

  return `${confirmation}${actionUndone}`;
};
