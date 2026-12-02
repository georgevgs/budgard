import type { Category } from '@/types/Category';
import type { TranslateFunction } from '@/constants/translate';

// A typed name always wins. It stays optional because asking for one is the
// step that makes logging a coffee feel like paperwork, but a row needs a
// label to be readable in a list, so the category stands in when it is blank.
export const describeExpense = (
  name: string,
  categoryId: string | null,
  categories: Category[],
  t: TranslateFunction,
): string => {
  const typed = name.trim();
  const category = categories.find((item) => item.id === categoryId);

  if ('' !== typed) {
    return typed;
  } else if (undefined !== category) {
    return category.name;
  } else {
    return t('expenses.quickAdd.untitled');
  }
};
