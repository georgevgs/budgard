import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { parseCurrencyInput } from '@/constants/utils';
import { useAuth } from '@/common/contexts/AuthContext';
import {
  useCategoriesData,
  usePlanBooksOrNull,
} from '@/common/contexts/DataContext';
import { linksOf, linksToWrite } from '@/constants/planLinks';
import { describeExpense } from '@/constants/expenseDescription';
import { prepareStoredTransactionAmount } from '@/constants/transactionAmount';
import type { ReceiptOptions } from '@/common/hooks/dataOps/useExpenseOps';
import type { UseCurrencyConversionCoreReturn } from '@/common/hooks/currency/useCurrencyConversionCore';
import type { ExpenseFormData } from '@/pages/expenses/validations';
import type { ExpenseWritePayload } from '@/common/api/dataService';
import type { Expense } from '@/types/Expense';

type UseExpenseSubmitArgs = {
  expense: Expense | undefined;
  conversion: UseCurrencyConversionCoreReturn;
  receiptFile: File | null;
  shouldRemoveExistingReceipt: boolean;
  onSubmit: (
    data: ExpenseWritePayload,
    expenseId?: string,
    receiptOptions?: ReceiptOptions,
  ) => void;
  onClose: () => void;
};

export const useExpenseSubmit = ({
  expense,
  conversion,
  receiptFile,
  shouldRemoveExistingReceipt,
  onSubmit,
  onClose,
}: UseExpenseSubmitArgs) => {
  const { session } = useAuth();
  const { t } = useTranslation();
  const { categories } = useCategoriesData();
  const books = usePlanBooksOrNull();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (values: ExpenseFormData) => {
    if (!session?.user?.id) {
      return;
    }

    setIsSubmitting(true);
    try {
      const rawAmount = parseCurrencyInput(values.amount);
      const dateStr = format(values.date, 'yyyy-MM-dd');
      const amount = await prepareStoredTransactionAmount(
        rawAmount,
        conversion,
      );

      const expenseData: ExpenseWritePayload = {
        ...amount,
        ...linksToWrite(books, linksOf(values)),
        description: describeExpense(
          values.description,
          normalizeCategoryId(values.category_id),
          categories,
          t,
        ),
        category_id: normalizeCategoryId(values.category_id),
        tag_id: values.tag_id ?? null,
        date: dateStr,
        user_id: session.user.id,
      };

      onSubmit(expenseData, expense?.id, {
        receiptFile,
        shouldRemoveExistingReceipt,
        existingReceiptPath: expense?.receipt_path ?? null,
      });
      onClose();
    } catch {
      conversion.flagRateError();
    } finally {
      setIsSubmitting(false);
    }
  };

  return { isSubmitting, handleSubmit };
};

const normalizeCategoryId = (categoryId: string): string | null => {
  if (categoryId === 'none') {
    return null;
  }

  return categoryId;
};
