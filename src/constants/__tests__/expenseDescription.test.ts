import { describe, expect, it } from 'vitest';
import { describeExpense } from '@/constants/expenseDescription';
import type { Category } from '@/types/Category';

const GROCERIES = { id: 'cat-1', name: 'Groceries' } as Category;
const t = (key: string) => key;

describe('describeExpense', () => {
  it('keeps a typed name', () => {
    expect(describeExpense('  Coffee ', 'cat-1', [GROCERIES], t)).toBe(
      'Coffee',
    );
  });

  it('uses the category name when the description is blank', () => {
    expect(describeExpense('', 'cat-1', [GROCERIES], t)).toBe('Groceries');
  });

  it('falls back to a generic label with no category', () => {
    expect(describeExpense('', null, [GROCERIES], t)).toBe(
      'expenses.quickAdd.untitled',
    );
  });
});
