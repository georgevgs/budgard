import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  useCategoriesData,
  useDataConfig,
  useExpensesData,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { useDelayedLoading } from '@/common/hooks/useDelayedLoading';
import { useProGate } from '@/common/hooks/useProGate';
import {
  useRecurringActions,
  type RecurringMode,
} from '@/pages/recurring/hooks/useRecurringActions';
import { getMonthlyAmount } from '@/constants/recurring';
import { roundMoney } from '@/constants/money';
import {
  findPriceChangeOrNull,
  type PriceChange,
} from '@/pages/recurring/utils/priceChange';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';
import { useRecurringSuggestions } from '@/pages/recurring/hooks/useRecurringSuggestions';

// The screen shows two lists behind one toggle — recurring expenses and
// recurring incomes — and the mode decides which data, which categories and
// which cap apply. Holding all of that here keeps the component to layout.
export const useRecurringList = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mode, setMode] = useState<RecurringMode>(() =>
    resolveInitialMode(searchParams),
  );
  const [isFormOpen, setIsFormOpen] = useState(false);

  // A caller that already knows which side the user was looking at (Plan's
  // money timeline, a push notification) can land here in the right mode via
  // ?mode=income instead of always opening on expenses. Consumed once, then
  // dropped so a later manual toggle isn't fought by a stale param on
  // back/forward navigation.
  useEffect(() => {
    if (!searchParams.has('mode')) {
      return;
    }
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);
  const [selectedExpense, setSelectedExpense] = useState<
    RecurringExpense | undefined
  >(undefined);

  const expenses = useExpensesData();
  const { recurringExpenses, recurringIncomes } = useRecurringData();
  const { expenseCategories, incomeCategories } = useCategoriesData();
  const { defaultCurrency, isInitialized, isSecondaryLoaded } = useDataConfig();
  const { allow } = useProGate();
  const isReady = isRecurringDataReady(isInitialized, isSecondaryLoaded);
  const showSkeleton = useDelayedLoading(!isReady);
  const suggestions = useRecurringSuggestions(mode);

  const closeForm = () => {
    setIsFormOpen(false);
    setSelectedExpense(undefined);
  };

  const actions = useRecurringActions({
    mode,
    selectedExpense,
    onDone: closeForm,
  });

  const isIncome = mode === 'income';
  const items = pick(isIncome, recurringIncomes, recurringExpenses);
  const categories = pick(isIncome, incomeCategories, expenseCategories);
  const activeItems = items.filter((item) => item.active);

  // The free cap applies to recurring expenses only; recurring incomes stay
  // uncapped on every plan.
  const handleAddClick = () => {
    // Recurring incomes stay uncapped on every plan, so only expenses are
    // counted against the free limit.
    if (!isIncome && !allow('recurringExpenses', recurringExpenses.length)) {
      return;
    }

    setIsFormOpen(true);
  };

  const monthlyTotal = activeItems.reduce(
    (sum, item) => sum + getMonthlyAmount(item),
    0,
  );

  const priceChangeById = items.reduce<Record<string, PriceChange | null>>(
    (changes, item) => ({
      ...changes,
      [item.id]: findPriceChangeForItemOrNull(
        isIncome,
        item,
        expenses,
        defaultCurrency,
      ),
    }),
    {},
  );

  return {
    mode,
    setMode,
    items,
    categories,
    activeCount: activeItems.length,
    monthlyTotal,
    yearlyTotal: roundMoney(monthlyTotal * 12, defaultCurrency),
    priceChangeById,
    handleUseAmount: actions.handleUseAmount,
    defaultCurrency,
    isReady,
    showSkeleton,
    isFormOpen,
    selectedExpense,
    openForm: () => setIsFormOpen(true),
    closeForm,
    handleAddClick,
    handleEdit: (expense: RecurringExpense) => {
      setSelectedExpense(expense);
      setIsFormOpen(true);
    },
    handleSubmit: actions.handleSubmit,
    handleDelete: actions.handleDelete,
    handleToggle: actions.handleToggle,
    suggestions: suggestions.suggestions,
    hasSuggestionsError: suggestions.hasLoadError,
    retrySuggestions: suggestions.retry,
    handleSuggestionAccept: suggestions.accept,
    handleSuggestionDismiss: suggestions.dismiss,
  };
};

// Only an active recurring expense is still being charged, so only it can
// have drifted from its plan. Incomes have no price to compare.
const findPriceChangeForItemOrNull = (
  isIncome: boolean,
  item: RecurringExpense,
  expenses: Expense[],
  currency: string,
): PriceChange | null => {
  if (false === isIncome && item.active) {
    return findPriceChangeOrNull(item, expenses, currency);
  } else {
    return null;
  }
};

const pick = <T>(isIncome: boolean, income: T, expense: T): T => {
  if (isIncome) {
    return income;
  }

  return expense;
};

export const resolveInitialMode = (params: URLSearchParams): RecurringMode => {
  if (params.get('mode') === 'income') {
    return 'income';
  }

  return 'expense';
};

export const isRecurringDataReady = (
  isInitialized: boolean,
  isSecondaryLoaded: boolean,
): boolean => isInitialized && isSecondaryLoaded;
