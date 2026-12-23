import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useExpenseSubmit } from '@/pages/expenses/hooks/useExpenseSubmit';
import type { UseCurrencyConversionCoreReturn } from '@/common/hooks/currency/useCurrencyConversionCore';
import type { Expense } from '@/types/Expense';

vi.mock('@/common/contexts/AuthContext', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } } }),
}));

vi.mock('@/common/contexts/DataContext', () => ({
  usePlanBooksOrNull: () => null,
  useCategoriesData: () => ({
    categories: [{ id: 'cat-1', name: 'Groceries' }],
  }),
}));

const CONVERSION = {
  selectedCurrency: 'EUR',
  defaultCurrency: 'EUR',
  flagRateError: vi.fn(),
} as unknown as UseCurrencyConversionCoreReturn;

describe('useExpenseSubmit', () => {
  it('saves the category name when the description is left blank', async () => {
    const onSubmit = vi.fn();
    const { result } = renderHook(() =>
      useExpenseSubmit({
        expense: undefined,
        conversion: CONVERSION,
        receiptFile: null,
        shouldRemoveExistingReceipt: false,
        onSubmit,
        onClose: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.handleSubmit({
        amount: '12,50',
        description: '',
        category_id: 'cat-1',
        date: new Date(2026, 0, 5),
      });
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Groceries' }),
      undefined,
      expect.anything(),
    );
  });

  it.each([
    ['tag-1', 'tag-1'],
    [undefined, null],
  ])('saves the form tag %s as %s on an edit', async (tagId, saved) => {
    const onSubmit = vi.fn();
    const { result } = renderHook(() =>
      useExpenseSubmit({
        expense: { id: 'e1', tag_id: 'tag-1' } as Expense,
        conversion: CONVERSION,
        receiptFile: null,
        shouldRemoveExistingReceipt: false,
        onSubmit,
        onClose: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.handleSubmit({
        amount: '12,50',
        description: 'Bread',
        category_id: 'cat-1',
        tag_id: tagId,
        date: new Date(2026, 0, 5),
      });
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ tag_id: saved }),
      'e1',
      expect.anything(),
    );
  });
});
