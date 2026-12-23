import { useCallback, useOptimistic, useTransition } from 'react';
import {
  useExpensesData,
  useCategoriesData,
  useTagsData,
} from '@/common/contexts/DataContext';
import { useExpenseOps } from '@/common/hooks/dataOps/useExpenseOps';
import type { ReceiptOptions } from '@/common/hooks/dataOps/useExpenseOps';
import type { ExpenseWritePayload } from '@/common/api/dataService';
import type { Expense } from '@/types/Expense';

export const useOptimisticExpenseActions = () => {
  const expenses = useExpensesData();
  const { expenseCategories: categories } = useCategoriesData();
  const tags = useTagsData();
  const {
    handleExpenseDelete: deleteExpense,
    handleExpenseSubmit: submitExpense,
  } = useExpenseOps();
  const [optimisticExpenses, addOptimisticExpense] = useOptimistic(
    expenses,
    expensesReducer,
  );
  const [, startTransition] = useTransition();

  const handleExpenseDelete = useCallback(
    (id: string) => {
      if (id.startsWith('temp-')) {
        return;
      }
      startTransition(async () => {
        addOptimisticExpense({ type: 'delete', id });
        await settleReportedOperation(deleteExpense(id));
      });
    },
    [addOptimisticExpense, deleteExpense],
  );

  const handleExpenseFormSubmit = useCallback(
    (
      data: ExpenseWritePayload,
      expenseId?: string,
      receiptOptions?: ReceiptOptions,
    ) => {
      startTransition(async () => {
        const category = categories.find(({ id }) => data.category_id === id);
        const tag = tags.find(({ id }) => data.tag_id === id);

        if (expenseId) {
          const existing = optimisticExpenses.find((e) => e.id === expenseId);
          if (existing) {
            addOptimisticExpense({
              type: 'update',
              expense: { ...existing, ...data, category, tag },
            });
          }
        } else {
          addOptimisticExpense({
            type: 'add',
            expense: newRow(data, { category, tag }),
          });
        }

        await settleReportedOperation(
          submitExpense(data, expenseId, receiptOptions),
        );
      });
    },
    [addOptimisticExpense, categories, tags, optimisticExpenses, submitExpense],
  );

  return {
    optimisticExpenses,
    handleExpenseDelete,
    handleExpenseFormSubmit,
  };
};

// The row the list renders before the server answers. A write payload carries
// ids; the list renders resolved objects, so the caller looks category and tag
// up and hands them in.
type ResolvedRefs = Pick<Expense, 'category' | 'tag'>;

const newRow = (data: ExpenseWritePayload, refs: ResolvedRefs): Expense => {
  return {
    id: `temp-${Date.now()}`,
    user_id: data.user_id!,
    amount: data.amount!,
    description: data.description!,
    date: data.date!,
    category_id: data.category_id,
    tag_id: data.tag_id,
    category: refs.category,
    tag: refs.tag,
    receipt_path: null,
    created_at: new Date().toISOString(),
  };
};

// Operation hooks already report recoverable failures with a retry toast.
// Letting that same error escape a transition replaces the authenticated app
// with the route error boundary instead of simply rolling back the optimistic
// row.
const settleReportedOperation = async (
  operation: Promise<void>,
): Promise<void> => {
  try {
    await operation;
  } catch {
    // The operation hook owns reporting and retry. Completing the transition
    // here lets useOptimistic restore the canonical data.
  }
};

type OptimisticAction =
  | { type: 'add'; expense: Expense }
  | { type: 'update'; expense: Expense }
  | { type: 'delete'; id: string };

const expensesReducer = (
  state: Expense[],
  action: OptimisticAction,
): Expense[] => {
  switch (action.type) {
    case 'add':
      return [action.expense, ...state];
    case 'update':
      return state.map((e) => {
        if (e.id === action.expense.id) {
          return action.expense;
        }

        return e;
      });
    case 'delete':
      return state.filter((e) => e.id !== action.id);
  }
};
