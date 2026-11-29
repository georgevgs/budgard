import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SwipeableRow } from '@/pages/activity/components/SwipeableRow';

const renderRow = (canSplit: boolean) => {
  const onSplit = vi.fn();
  const onDelete = vi.fn();
  render(
    <SwipeableRow
      canSplit={canSplit}
      splitLabel="Split Fuel"
      deleteLabel="Delete Fuel"
      onSplit={onSplit}
      onDelete={onDelete}
    >
      <span>Fuel</span>
    </SwipeableRow>,
  );

  return { onSplit, onDelete };
};

describe('SwipeableRow', () => {
  it('reveals an ink Split beside a red Delete for a splittable expense', () => {
    const { onSplit, onDelete } = renderRow(true);
    const split = screen.getByLabelText('Split Fuel');
    const remove = screen.getByLabelText('Delete Fuel');

    expect(split).toHaveClass('bg-foreground', 'rounded-full');
    expect(remove).toHaveClass('bg-destructive', 'rounded-full');
    fireEvent.click(split);
    fireEvent.click(remove);
    expect(onSplit).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('reveals only Delete when the row cannot be split', () => {
    renderRow(false);

    expect(screen.queryByLabelText('Split Fuel')).toBeNull();
    expect(screen.getByLabelText('Delete Fuel')).toBeInTheDocument();
  });
});
