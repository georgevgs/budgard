import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  amountToInput,
  formatCurrencyInput,
  parseCurrencyInput,
} from '@/constants/utils';
import { MAX_BUDGET_AMOUNT } from '@/constants/validations';
import {
  useCategoriesData,
  useCategoryBudgetsData,
  useDataConfig,
  useExpensesData,
} from '@/common/contexts/DataContext';
import { useBudgetOps } from '@/common/hooks/dataOps/useBudgetOps';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { useToast } from '@/common/hooks/useToast';
import { getRecentCategoryAverages } from '@/pages/plan/utils/recentCategoryAverages';
import type { Category } from '@/types/Category';
import type { CategoryBudget } from '@/types/CategoryBudget';

export type CategoryBudgetTotals = {
  allocated: number;
  withCap: number;
  total: number;
};

// Per-category caps are edited as a sheet of drafts and saved in one go, so
// the whole screen is one unit of work: nothing is written until Save, and a
// single invalid amount blocks the batch rather than half-applying it.
export const useCategoryBudgetDrafts = (
  isOpen: boolean,
  onClose: () => void,
) => {
  const { t } = useTranslation();
  const { expenseCategories } = useCategoriesData();
  const categoryBudgets = useCategoryBudgetsData();
  const { defaultCurrency, monthlyBudget } = useDataConfig();
  const { handleCategoryBudgetUpsert, handleCategoryBudgetDelete } =
    useBudgetOps();
  const { toast } = useToast();
  const expenses = useExpensesData();
  const now = useCurrentDate();

  // A hook that mounts already open must still seed, an empty draft against an
  // existing cap reads as cleared and deletes it.
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    seedDrafts(isOpen, expenseCategories, categoryBudgets, defaultCurrency),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setDrafts(
        buildInitialDrafts(expenseCategories, categoryBudgets, defaultCurrency),
      );
      setError(null);
    }
  }

  const sortedCategories = useMemo(
    () => [...expenseCategories].sort((a, b) => a.name.localeCompare(b.name)),
    [expenseCategories],
  );

  const totals = useMemo(
    () => computeTotals(expenseCategories, drafts),
    [expenseCategories, drafts],
  );

  const updateDraft = (categoryId: string, raw: string) => {
    setError(null);
    setDrafts((prev) => ({ ...prev, [categoryId]: formatCurrencyInput(raw) }));
  };

  const clearDraft = (categoryId: string) => {
    setError(null);
    setDrafts((prev) => ({ ...prev, [categoryId]: '' }));
  };

  const recentAverages = useMemo(
    () => getRecentCategoryAverages(expenses, now, defaultCurrency),
    [expenses, now, defaultCurrency],
  );
  const canFillFromRecentSpending = expenseCategories.some((category) =>
    recentAverages.has(category.id),
  );

  const fillFromRecentSpending = () => {
    const suggested = buildSuggestedDrafts(
      expenseCategories,
      recentAverages,
      defaultCurrency,
    );

    setError(null);
    setDrafts((previous) => ({ ...previous, ...suggested }));
  };

  const handleSave = async () => {
    const diff = computeDiff(expenseCategories, categoryBudgets, drafts);

    if (diff.invalidNames.length > 0) {
      setError(
        t('budget.categoryBudgets.invalidAmountFor', {
          names: diff.invalidNames.join(', '),
        }),
      );

      return;
    }

    if (diff.upserts.length === 0 && diff.deletes.length === 0) {
      onClose();

      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await Promise.all([
        ...diff.upserts.map(({ categoryId, amount }) =>
          handleCategoryBudgetUpsert(categoryId, amount),
        ),
        ...diff.deletes.map((categoryId) =>
          handleCategoryBudgetDelete(categoryId),
        ),
      ]);
      toast({
        variant: 'success',
        title: t('budget.categoryBudgets.savedTitle'),
      });
      onClose();
    } catch {
      // The error toast is raised by useBudgetOps.
    } finally {
      setIsSaving(false);
    }
  };

  return {
    sortedCategories,
    drafts,
    totals,
    monthlyBudget,
    defaultCurrency,
    isSaving,
    error,
    updateDraft,
    clearDraft,
    canFillFromRecentSpending,
    fillFromRecentSpending,
    handleSave,
  };
};

type Diff = {
  upserts: { categoryId: string; amount: number }[];
  deletes: string[];
  invalidNames: string[];
};

const buildInitialDrafts = (
  categories: Category[],
  budgets: CategoryBudget[],
  currency: string,
): Record<string, string> => {
  const map: Record<string, string> = {};
  const byCategoryId = new Map(budgets.map((b) => [b.category_id, b]));

  for (const cat of categories) {
    const existing = byCategoryId.get(cat.id);
    if (existing) {
      map[cat.id] = amountToInput(existing.monthly_amount, currency);
      continue;
    }
    map[cat.id] = '';
  }

  return map;
};

const buildSuggestedDrafts = (
  categories: Category[],
  averages: Map<string, number>,
  currency: string,
): Record<string, string> => {
  const suggested: Record<string, string> = {};

  for (const category of categories) {
    const average = averages.get(category.id);

    if (undefined !== average) {
      suggested[category.id] = amountToInput(average, currency);
    }
  }

  return suggested;
};

const seedDrafts = (
  isOpen: boolean,
  categories: Category[],
  budgets: CategoryBudget[],
  currency: string,
): Record<string, string> => {
  if (isOpen) {
    return buildInitialDrafts(categories, budgets, currency);
  } else {
    return {};
  }
};

const computeTotals = (
  categories: Category[],
  drafts: Record<string, string>,
) => {
  let allocated = 0;
  let withCap = 0;

  for (const cat of categories) {
    const raw = drafts[cat.id] ?? '';
    if (!raw) {
      continue;
    }
    const amount = parseCurrencyInput(raw);
    if (amount > 0) {
      allocated += amount;
      withCap += 1;
    }
  }

  return { allocated, withCap, total: categories.length };
};

const computeDiff = (
  categories: Category[],
  budgets: CategoryBudget[],
  drafts: Record<string, string>,
): Diff => {
  const byCategoryId = new Map(budgets.map((b) => [b.category_id, b]));
  const upserts: { categoryId: string; amount: number }[] = [];
  const deletes: string[] = [];
  const invalidNames: string[] = [];

  const draftedCategories = categories.filter(
    (cat) => undefined !== drafts[cat.id],
  );

  for (const cat of draftedCategories) {
    const raw = drafts[cat.id] ?? '';
    const existing = byCategoryId.get(cat.id);

    if (raw === '') {
      if (existing) {
        deletes.push(cat.id);
      }
      continue;
    }

    const amount = parseCurrencyInput(raw);
    if (
      false === Number.isFinite(amount) ||
      0 >= amount ||
      MAX_BUDGET_AMOUNT < amount
    ) {
      invalidNames.push(cat.name);
      continue;
    }

    if (!existing || existing.monthly_amount !== amount) {
      upserts.push({ categoryId: cat.id, amount });
    }
  }

  return { upserts, deletes, invalidNames };
};
