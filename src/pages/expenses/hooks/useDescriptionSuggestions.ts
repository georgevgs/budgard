import { useMemo, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import {
  useExpensesData,
  usePlanBooksOrNull,
} from '@/common/contexts/DataContext';
import { rememberedLinks } from '@/constants/planLinks';
import type { ExpenseFormData } from '@/pages/expenses/validations';
import type { Expense } from '@/types/Expense';

export const useDescriptionSuggestions = (
  form: UseFormReturn<ExpenseFormData>,
) => {
  const allExpenses = useExpensesData();
  const books = usePlanBooksOrNull();
  const [areSuggestionsOpen, setAreSuggestionsOpen] = useState(false);
  const descriptionValue = form.watch('description');

  const suggestions = useMemo(() => {
    const seen = new Map<string, Expense>();
    const sorted = [...allExpenses].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    for (const expense of sorted) {
      const key = expense.description.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, expense);
      }
    }

    return Array.from(seen.values());
  }, [allExpenses]);

  const filteredSuggestions = useMemo(() => {
    const query = descriptionValue.trim().toLowerCase();
    if (!query) {
      return [];
    }

    return suggestions
      .filter((suggestion) =>
        suggestion.description.toLowerCase().includes(query),
      )
      .slice(0, 5);
  }, [suggestions, descriptionValue]);

  const handleSuggestionSelect = (selected: Expense) => {
    form.setValue('description', selected.description, {
      shouldValidate: true,
      shouldDirty: true,
    });
    form.setValue('category_id', selected.category_id ?? 'none', {
      shouldValidate: true,
      shouldDirty: true,
    });
    form.setValue('tag_id', selected.tag_id ?? undefined, {
      shouldValidate: true,
      shouldDirty: true,
    });
    const links = rememberedLinks(selected.description, allExpenses, books);
    form.setValue('allocation_id', links.allocation_id);
    form.setValue('payment_source_id', links.payment_source_id);
    setAreSuggestionsOpen(false);
  };

  const isPopoverOpen = areSuggestionsOpen && filteredSuggestions.length > 0;

  return {
    isPopoverOpen,
    setAreSuggestionsOpen,
    filteredSuggestions,
    handleSuggestionSelect,
  };
};

export type UseDescriptionSuggestionsReturn = ReturnType<
  typeof useDescriptionSuggestions
>;
