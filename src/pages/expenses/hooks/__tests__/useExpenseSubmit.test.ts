import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useExpenseSubmit } from '@/pages/expenses/hooks/useExpenseSubmit';
import type { UseCurrencyConversionCoreReturn } from '@/common/hooks/currency/useCurrencyConversionCore';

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
});
