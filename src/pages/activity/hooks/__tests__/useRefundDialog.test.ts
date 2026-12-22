import { act, renderHook } from '@testing-library/react';
import { format } from 'date-fns';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRefundDialog } from '@/pages/activity/hooks/useRefundDialog';
import type { Expense } from '@/types/Expense';

const data = vi.hoisted(() => ({ expenses: [] as unknown[] }));
const submit = vi.hoisted(() => vi.fn());

vi.mock('@/common/contexts/DataContext', () => ({
  usePlanBooksOrNull: () => null,
  useRecurringData: () => ({ recurringExpenses: [], recurringIncomes: [] }),
  useExpensesData: () => data.expenses,
}));
vi.mock('@/common/hooks/dataOps/useExpenseOps', () => ({
  useExpenseOps: () => ({ handleExpenseSubmit: submit }),
}));

const charge = {
  id: 'e1',
  amount: 50,
  date: '2026-08-01',
  description: 'Shoes',
  category_id: 'cat-1',
} as Expense;

const refundRow = (amount: number) =>
  ({
    id: `r-${amount}`,
    amount: -amount,
    refunded_expense_id: 'e1',
  }) as Expense;

const renderRefund = (onOpenChange = vi.fn()) =>
  renderHook(
    (props: { expense: Expense }) =>
      useRefundDialog({ expense: props.expense, onOpenChange }),
    { initialProps: { expense: charge } },
  );

beforeEach(() => {
  vi.clearAllMocks();
  data.expenses = [charge];
  submit.mockResolvedValue(undefined);
});

describe('useRefundDialog', () => {
  it('keeps what the user typed when the expense arrives as a new object', () => {
    const { result, rerender } = renderRefund();

    act(() => result.current.setAmount('5,00'));
    rerender({ expense: { ...charge } });

    expect(result.current.amount).toBe('5,00');
  });

  it('defaults to what is still refundable and to today', () => {
    data.expenses = [charge, refundRow(20)];
    const { result } = renderRefund();

    expect(result.current.refundable).toBe(30);
    expect(result.current.amount).toBe('30,00');
    expect(format(result.current.date, 'yyyy-MM-dd')).toBe(
      format(new Date(), 'yyyy-MM-dd'),
    );
  });

  it('updates the limits when a refund lands but leaves the typed amount', () => {
    const { result, rerender } = renderRefund();

    act(() => result.current.setAmount('40,00'));
    expect(result.current.canConfirm).toBe(true);

    data.expenses = [charge, refundRow(20)];
    rerender({ expense: charge });

    expect(result.current.refundable).toBe(30);
    expect(result.current.amount).toBe('40,00');
    expect(result.current.canConfirm).toBe(false);
  });

  it('submits a negative amount tied to the charge and closes', async () => {
    const onOpenChange = vi.fn();
    const { result } = renderRefund(onOpenChange);

    act(() => result.current.setAmount('5,00'));
    await act(async () => {
      await result.current.confirm();
    });

    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: -5,
        refunded_expense_id: 'e1',
        category_id: 'cat-1',
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
