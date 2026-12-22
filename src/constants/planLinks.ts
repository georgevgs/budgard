import { resolveAllocationIdOrNull } from '@/constants/budgetPlan';
import type { PlanBooks } from '@/types/BudgetPlan';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

export type PlanLinks = {
  allocation_id: string | null;
  payment_source_id: string | null;
};

export const NO_LINK = 'none';

const EMPTY_LINKS: PlanLinks = { allocation_id: null, payment_source_id: null };

export const isPlanActive = (books: PlanBooks | null): books is PlanBooks =>
  null !== books && books.plan.is_enabled;

type LinkedRow = { [Key in keyof PlanLinks]?: string | null };

export const linksOf = (row: LinkedRow | undefined): PlanLinks => {
  if (undefined === row) {
    return EMPTY_LINKS;
  } else {
    return {
      allocation_id: row.allocation_id ?? null,
      payment_source_id: row.payment_source_id ?? null,
    };
  }
};

// Without a plan the columns are left out of the write altogether, the simple
// budget never touches them.
export const linksToWrite = (
  books: PlanBooks | null,
  links: PlanLinks,
): Partial<PlanLinks> => {
  if (isPlanActive(books)) {
    return links;
  } else {
    return {};
  }
};

// What the same merchant was paid from last time. The latest expense wins, so
// one correction is enough to change the habit.
export const rememberedLinks = (
  description: string,
  expenses: Expense[],
  books: PlanBooks | null,
): PlanLinks => {
  const name = merchantKey(description);
  const latest = expenses
    .filter((expense) => name === merchantKey(expense.description))
    .sort((left, right) => right.created_at.localeCompare(left.created_at))[0];

  if (isPlanActive(books) && '' !== name) {
    return withoutArchived(linksOf(latest), books);
  } else {
    return EMPTY_LINKS;
  }
};

const merchantKey = (description: string): string =>
  description.trim().toLowerCase().replace(/\s+/g, ' ');

const withoutArchived = (links: PlanLinks, books: PlanBooks): PlanLinks => {
  const isOpen = books.allocations.some(
    (allocation) =>
      links.allocation_id === allocation.id && false === allocation.is_archived,
  );
  if (isOpen) {
    return links;
  } else {
    return { ...links, allocation_id: null };
  }
};

// A refund goes back to the allocation that paid, also when only the bill's
// schedule named it.
export const refundLinks = (
  expense: Expense,
  recurringExpenses: RecurringExpense[],
  books: PlanBooks | null,
): Partial<PlanLinks> =>
  linksToWrite(books, {
    allocation_id: resolveAllocationIdOrNull(expense, recurringExpenses, []),
    payment_source_id: expense.payment_source_id ?? null,
  });
