import { describe, expect, it } from 'vitest';
import {
  linksToWrite,
  refundLinks,
  rememberedLinks,
} from '@/constants/planLinks';
import type { PlanBooks } from '@/types/BudgetPlan';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';

const books = (isEnabled = true, isArchived = false): PlanBooks =>
  ({
    plan: { is_enabled: isEnabled },
    allocations: [
      { id: 'fun', is_archived: false },
      { id: 'food', is_archived: isArchived },
    ],
    sources: [],
    fundings: [],
    snapshots: [],
  }) as unknown as PlanBooks;

const expense = (fields: Partial<Expense>): Expense => ({
  id: 'e',
  user_id: 'u',
  amount: 10,
  description: 'Corner  Cafe',
  date: '2026-12-01',
  created_at: '2026-12-01T10:00:00Z',
  ...fields,
});

const HISTORY = [
  expense({ allocation_id: 'food', created_at: '2026-12-05T10:00:00Z' }),
  expense({ allocation_id: 'fun', created_at: '2026-12-01T10:00:00Z' }),
];

describe('rememberedLinks', () => {
  it('reuses the latest choice for the merchant, whatever the spacing or case', () => {
    expect(rememberedLinks(' corner cafe', HISTORY, books())).toEqual({
      allocation_id: 'food',
      payment_source_id: null,
    });
  });

  it('forgets a choice the user has since taken back', () => {
    const latest = expense({ created_at: '2026-12-09T10:00:00Z' });

    expect(
      rememberedLinks('Corner Cafe', [...HISTORY, latest], books())
        .allocation_id,
    ).toBeNull();
  });

  it('skips an allocation that left the plan, a blank name and a paused plan', () => {
    expect(
      rememberedLinks('Corner Cafe', HISTORY, books(true, true)).allocation_id,
    ).toBeNull();
    expect(rememberedLinks('', HISTORY, books()).allocation_id).toBeNull();
    expect(
      rememberedLinks('Corner Cafe', HISTORY, books(false)).allocation_id,
    ).toBeNull();
  });
});

describe('writing links', () => {
  const links = { allocation_id: 'food', payment_source_id: null };

  it('leaves the columns out for the simple budget', () => {
    expect(linksToWrite(null, links)).toEqual({});
    expect(linksToWrite(books(false), links)).toEqual({});
    expect(linksToWrite(books(), links)).toEqual(links);
  });

  it('refunds a bill to the allocation its schedule named', () => {
    const bills = [{ id: 'r', allocation_id: 'food' } as RecurringExpense];

    expect(
      refundLinks(expense({ recurring_expense_id: 'r' }), bills, books())
        .allocation_id,
    ).toBe('food');
  });
});
