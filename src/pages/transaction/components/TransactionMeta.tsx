import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import EyeOff from 'lucide-react/dist/esm/icons/eye-off';
import {
  useCategoriesData,
  usePlanBooksOrNull,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { resolveAllocationIdOrNull } from '@/constants/budgetPlan';
import { isPlanActive } from '@/constants/planLinks';
import { getColorDiscStyle } from '@/constants/categoryColor';
import type { Expense } from '@/types/Expense';
import type { EmbeddedTag } from '@/types/Tag';
import type { TranslateFunction } from '@/constants/translate';

type TransactionMetaProps = {
  transaction: Expense;
  isExcluded: boolean;
};

// The chips under the amount: what it was filed as, and whether it counts.
export const TransactionMeta = ({
  transaction,
  isExcluded,
}: TransactionMetaProps) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {renderCategory(transaction, t)}
      {collectTags(transaction).map((tag) => (
        <span
          key={tag.id}
          className="rounded-full px-3 py-1 text-xs font-medium"
          style={getColorDiscStyle(tag.color)}
        >
          {tag.name}
        </span>
      ))}
      <AllocationChip transaction={transaction} />
      {renderExcludedBadge(isExcluded, t)}
    </div>
  );
};

// Which part of the full plan paid for it.
const AllocationChip = ({ transaction }: { transaction: Expense }) => {
  const books = usePlanBooksOrNull();
  const { categories } = useCategoriesData();
  const { recurringExpenses } = useRecurringData();

  if (isPlanActive(books) && 'income' !== transaction.type) {
    const allocationId = resolveAllocationIdOrNull(
      transaction,
      recurringExpenses,
      categories,
    );

    return books.allocations
      .filter((allocation) => allocationId === allocation.id)
      .map((allocation) => (
        <Link
          key={allocation.id}
          to="/plan"
          viewTransition
          className="relative rounded-[0.875rem] bg-muted px-3 py-1 after:absolute after:-inset-y-2.5 after:inset-x-0 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {allocation.name}
        </Link>
      ));
  } else {
    return null;
  }
};

// Primary tag first, then the Pro-only extras, matching the ordering rule in
// constants/expenseTags. Extras arrive flattened from the expense_tags join and can
// repeat the primary, so it is de-duped here rather than trusted.
const collectTags = (transaction: Expense): EmbeddedTag[] => {
  const tags: EmbeddedTag[] = [];
  if (transaction.tag) {
    tags.push(transaction.tag);
  }
  for (const tag of transaction.extra_tags ?? []) {
    if (!tags.some((existing) => existing.id === tag.id)) {
      tags.push(tag);
    }
  }

  return tags;
};

const renderCategory = (transaction: Expense, t: TranslateFunction) => {
  const { category } = transaction;
  if (undefined !== category && null !== category && '' !== category.name) {
    return (
      <Link
        to={`/activity?category=${category.id}&month=${transaction.date.slice(0, 7)}`}
        viewTransition
        aria-label={t('transaction.categoryLink', { name: category.name })}
        className="relative rounded-full px-3 py-1 text-xs font-medium transition-opacity after:absolute after:-inset-y-2.5 after:inset-x-0 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={getColorDiscStyle(category.color)}
      >
        {category.name}
      </Link>
    );
  } else {
    return (
      <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
        {t('activity.uncategorized')}
      </span>
    );
  }
};

// The one piece of state on this screen that changes what every other screen
// reports, so it is stated on the transaction itself rather than only living
// as a switch further down the page.
const renderExcludedBadge = (isExcluded: boolean, t: TranslateFunction) => {
  if (!isExcluded) {
    return null;
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/14 px-3 py-1 text-xs font-semibold text-warning-ink">
      <EyeOff className="h-3 w-3" aria-hidden="true" />
      {t('transaction.excludedBadge')}
    </span>
  );
};
