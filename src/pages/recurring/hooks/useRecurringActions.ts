import { usePlanBooksOrNull } from '@/common/contexts/DataContext';
import { linksOf, linksToWrite } from '@/constants/planLinks';
import { toIsoDate } from '@/constants/dates';
import { useAuth } from '@/common/contexts/AuthContext';
import { useRecurringExpenseOps } from '@/common/hooks/dataOps/useRecurringExpenseOps';
import { useRecurringIncomeOps } from '@/common/hooks/dataOps/useRecurringIncomeOps';
import { parseCurrencyInput } from '@/constants/utils';
import type { RecurringExpenseFormData } from '@/pages/recurring/validations';
import type { RecurringExpense } from '@/types/RecurringExpense';

export type RecurringMode = 'expense' | 'income';

type UseRecurringActionsArgs = {
  mode: RecurringMode;
  selectedExpense: RecurringExpense | undefined;
  onDone: () => void;
};

export const useRecurringActions = ({
  mode,
  selectedExpense,
  onDone,
}: UseRecurringActionsArgs) => {
  const { session } = useAuth();
  const books = usePlanBooksOrNull();
  const {
    handleRecurringExpenseSubmit: submitRecurringExpense,
    handleRecurringExpenseDelete: deleteRecurringExpense,
    handleRecurringExpenseToggle: toggleRecurringExpense,
  } = useRecurringExpenseOps();
  const {
    handleRecurringIncomeSubmit: submitRecurringIncome,
    handleRecurringIncomeDelete: deleteRecurringIncome,
    handleRecurringIncomeToggle: toggleRecurringIncome,
  } = useRecurringIncomeOps();

  const handleSubmit = async (values: RecurringExpenseFormData) => {
    if (!session?.user?.id) {
      return;
    }

    try {
      let categoryId: string | null = values.category_id;
      if (values.category_id === 'none') {
        categoryId = null;
      }

      const data: Partial<RecurringExpense> = {
        amount: parseCurrencyInput(values.amount),
        description: values.description,
        category_id: categoryId,
        ...scheduleOf(values),
        ...linksToWrite(books, linksOf(values)),
        user_id: session.user.id,
      };

      if (mode === 'income') {
        await submitRecurringIncome(data, selectedExpense?.id);
      } else {
        await submitRecurringExpense(data, selectedExpense?.id);
      }

      onDone();
    } catch {
      // Error handling is done in the hook
    }
  };

  const handleDelete = async (id: string) => {
    try {
      if (mode === 'income') {
        await deleteRecurringIncome(id);
      } else {
        await deleteRecurringExpense(id);
      }
    } catch {
      // Error handling is done in the hook
    }
  };

  const handleToggle = async (id: string, active: boolean) => {
    try {
      if (mode === 'income') {
        await toggleRecurringIncome(id, active);
      } else {
        await toggleRecurringExpense(id, active);
      }
    } catch {
      // Error handling is done in the hook
    }
  };

  const handleUseAmount = async (id: string, amount: number) => {
    try {
      await submitRecurringExpense({ amount }, id);
    } catch {
      // Error handling is done in the hook
    }
  };

  return { handleSubmit, handleDelete, handleToggle, handleUseAmount };
};

type Schedule = Pick<
  RecurringExpense,
  'frequency' | 'interval_count' | 'start_date' | 'end_date'
>;

// Only yearly schedules skip years, any other keeps an interval of one.
const scheduleOf = (values: RecurringExpenseFormData): Schedule => {
  const start = toIsoDate(values.start_date);

  if ('once' === values.frequency) {
    return {
      frequency: 'monthly',
      interval_count: 1,
      start_date: start,
      end_date: start,
    };
  } else {
    return {
      frequency: values.frequency,
      interval_count: intervalFor(values),
      start_date: start,
      end_date: endOrNull(values.end_date),
    };
  }
};

const intervalFor = (values: RecurringExpenseFormData): number => {
  if ('yearly' === values.frequency) {
    return values.interval_count ?? 1;
  } else {
    return 1;
  }
};

const endOrNull = (date: Date | undefined): string | null => {
  if (undefined === date) {
    return null;
  } else {
    return toIsoDate(date);
  }
};
