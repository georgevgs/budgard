import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import {
  useExpensesData,
  usePlanBooksOrNull,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { refundLinks } from '@/constants/planLinks';
import { useExpenseOps } from '@/common/hooks/dataOps/useExpenseOps';
import { parseCurrencyInput, amountToInput } from '@/constants/utils';
import { roundMoney, sumAmounts } from '@/constants/money';
import type { Expense } from '@/types/Expense';

type UseRefundDialogArgs = {
  expense: Expense;
  onOpenChange: (open: boolean) => void;
};

/**
 * State and limits for refunding a charge.
 *
 * The limit is what is still refundable, not what was originally charged.
 * Capping each refund against the original amount would let the same €50
 * charge be refunded €50 five times and net to −€200, because nothing ties a
 * refund to the row it reverses. `refunded_expense_id` does, so the remaining
 * balance is answerable and the credit carries an audit trail back to its
 * charge.
 */
export const useRefundDialog = ({
  expense,
  onOpenChange,
}: UseRefundDialogArgs) => {
  const { t } = useTranslation();
  const allExpenses = useExpensesData();
  const { handleExpenseSubmit } = useExpenseOps();

  const alreadyRefunded = sumRefundsFor(allExpenses, expense.id);
  const refundable = roundMoney(expense.amount - alreadyRefunded);

  const { recurringExpenses } = useRecurringData();
  const books = usePlanBooksOrNull();
  const [amount, setAmount] = useState(() => amountToInput(refundable));
  const [date, setDate] = useState<Date>(() => new Date());
  const [isSaving, setIsSaving] = useState(false);

  const parsed = parseCurrencyInput(amount);

  const confirm = async () => {
    setIsSaving(true);
    try {
      await handleExpenseSubmit({
        amount: -parsed,
        description: t('expenses.refund.entryDescription', {
          description: expense.description,
        }),
        category_id: expense.category_id ?? null,
        refunded_expense_id: expense.id,
        ...refundLinks(expense, recurringExpenses, books),
        // The local calendar day the user picked, not a UTC instant.
        date: format(date, 'yyyy-MM-dd'),
        type: 'expense',
      });
      onOpenChange(false);
    } catch {
      // error toast handled by useExpenseOps
    }
    setIsSaving(false);
  };

  return {
    amount,
    setAmount,
    date,
    setDate,
    isSaving,
    alreadyRefunded,
    refundable,
    canConfirm: parsed > 0 && parsed <= refundable && !isSaving,
    confirm,
  };
};

// Refunds are stored negative, so their magnitudes are what has come back.
const sumRefundsFor = (expenses: Expense[], expenseId: string): number => {
  const refunds = expenses
    .filter((row) => row.refunded_expense_id === expenseId)
    .map((row) => Math.abs(row.amount));

  return sumAmounts(refunds);
};
