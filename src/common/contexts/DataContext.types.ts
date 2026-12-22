import type { OnDemandDomain } from '@/common/hooks/data/dataOptional';
import type { HistoryStatus } from '@/common/hooks/data/dataReducer';
import type { Dispatch, SetStateAction } from 'react';
import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';
import type { Tag } from '@/types/Tag';
import type { ExpenseTemplate } from '@/types/ExpenseTemplate';
import type { CategoryBudget } from '@/types/CategoryBudget';
import type { PlanBooks } from '@/types/BudgetPlan';
import type { NotificationPreferences } from '@/types/Budget';

// The combined DataState/DataContextType pair died with the useData() shim —
// consumers subscribe to the per-slice contexts in DataContext.tsx instead.

// Actions never change reference after mount (setters are stable, refresh
// callbacks have stable deps). Splitting them into their own context lets
// action-only consumers (forms, dataOps hooks) skip re-renders triggered
// by data mutations.
export type DataActions = {
  refreshData: () => Promise<void>;
  loadOptionalData: (
    domain: OnDemandDomain,
    isForced?: boolean,
  ) => Promise<void>;
  loadHistory: () => Promise<void>;
  refreshExpenses: () => Promise<void>;
  refreshIncomes: () => Promise<void>;
  // Refs to latest data — read inside callbacks without triggering re-renders.
  expensesRef: { readonly current: Expense[] };
  setCategories: Dispatch<SetStateAction<Category[]>>;
  setExpenses: Dispatch<SetStateAction<Expense[]>>;
  setIncomes: Dispatch<SetStateAction<Expense[]>>;
  setRecurringExpenses: Dispatch<SetStateAction<RecurringExpense[]>>;
  setRecurringIncomes: Dispatch<SetStateAction<RecurringExpense[]>>;
  setTags: Dispatch<SetStateAction<Tag[]>>;
  setTemplates: Dispatch<SetStateAction<ExpenseTemplate[]>>;
  setCategoryBudgets: Dispatch<SetStateAction<CategoryBudget[]>>;
  setPlanBooks: Dispatch<SetStateAction<PlanBooks | null>>;
  setMonthlyBudget: Dispatch<SetStateAction<number | null>>;
  setDefaultCurrency: Dispatch<SetStateAction<string>>;
  setDefaultSavingsPct: Dispatch<SetStateAction<number | null>>;
  setDailyReminderHour: Dispatch<SetStateAction<number | null>>;
  setNotificationPreferences: Dispatch<SetStateAction<NotificationPreferences>>;
};

// Slow-changing scalars that handlers need (mostly for optimistic rollback).
// Carved out so consumers don't re-render on every expense/income mutation.
export type DataConfig = {
  isInitialized: boolean;
  // Flips true after recurring incomes finish loading. Plan waits on this.
  isSecondaryLoaded: boolean;
  // Only `ready` means the pre-cutoff tail is present.
  historyStatus: HistoryStatus;
  hasBootLoadError: boolean;
  monthlyBudget: number | null;
  defaultCurrency: string;
  defaultSavingsPct: number | null;
  dailyReminderHour: number | null;
  notificationPreferences: NotificationPreferences;
};

export type CategoriesSlice = {
  categories: Category[];
  expenseCategories: Category[];
  incomeCategories: Category[];
};

export type RecurringSlice = {
  recurringExpenses: RecurringExpense[];
  recurringIncomes: RecurringExpense[];
};
