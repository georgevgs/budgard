import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecurringExpenseCardActions } from '@/pages/recurring/components/RecurringExpenseCardActions';
import type { RecurringExpense } from '@/types/RecurringExpense';

const makeRecurring = (): RecurringExpense => ({
  id: 'r1',
  user_id: 'u1',
  amount: 9,
  description: 'Music',
  frequency: 'monthly',
  start_date: '2026-08-01',
  created_at: '2026-08-01T10:00:00Z',
  active: true,
});

const renderActions = (expense: RecurringExpense) => {
  const onEdit = vi.fn();
  const onDelete = vi.fn();

  render(
    <RecurringExpenseCardActions
      expense={expense}
      onEdit={onEdit}
      onDelete={onDelete}
    />,
  );

  return { onEdit, onDelete };
};

const openMenu = () => {
  fireEvent.pointerDown(
    screen.getByRole('button', { name: 'common.openMenu' }),
    {
      button: 0,
      ctrlKey: false,
      pointerId: 1,
      pointerType: 'mouse',
    },
  );
};

describe('RecurringExpenseCardActions', () => {
  it('offers Edit and Delete only', () => {
    renderActions(makeRecurring());

    openMenu();

    expect(
      screen.getAllByRole('menuitem').map((item) => item.textContent),
    ).toEqual(['common.edit', 'common.delete']);
  });

  it('hands Edit to the parent on the next tick, not inside the click', async () => {
    const expense = makeRecurring();
    const { onEdit } = renderActions(expense);

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'common.edit' }));

    expect(onEdit).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(onEdit).toHaveBeenCalledWith(expense);
    });
  });

  it('confirms before deleting and deletes on confirm', async () => {
    const { onDelete } = renderActions(makeRecurring());

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'common.delete' }));
    await screen.findByText('recurring.deleteTitle');
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'common.delete',
      }),
    );

    expect(onDelete).toHaveBeenCalledWith('r1');
  });
});
