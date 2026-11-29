import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { QuickAddCategories } from '@/common/components/common/QuickAddCategories';
import type { Category } from '@/types/Category';

const category = (id: string): Category =>
  ({ id, name: id, icon: '🛒', color: '#ff8300', type: 'expense' }) as Category;

describe('QuickAddCategories', () => {
  it('draws the picked chip orange with a white label and the rest grey', () => {
    render(
      <QuickAddCategories
        categories={[category('Groceries'), category('Coffee')]}
        selectedId="Groceries"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole('radio', { name: /Groceries/ })).toHaveClass(
      'bg-primary',
      'text-primary-foreground',
    );
    expect(screen.getByRole('radio', { name: /Coffee/ })).toHaveClass(
      'bg-muted',
    );
  });

  it('clears the pick when the picked chip is tapped again', () => {
    const onSelect = vi.fn();
    render(
      <QuickAddCategories
        categories={[category('Groceries')]}
        selectedId="Groceries"
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByRole('radio', { name: /Groceries/ }));

    expect(onSelect).toHaveBeenCalledWith(null);
  });
});
