import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { WhereItWentTile } from '@/pages/analytics/components/tiles/WhereItWentTile';
import type { CategoryRow } from '@/pages/analytics/hooks/useAnalyticsData';

vi.mock('@/common/contexts/DataContext', () => ({
  useDataConfig: () => ({ defaultCurrency: 'EUR' }),
}));

const row = (id: string, amount: number): CategoryRow => ({
  id,
  name: id,
  color: '#ff8300',
  icon: null,
  amount,
  monthlyAmounts: [amount, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
});

describe('WhereItWentTile', () => {
  it('ranks the categories in greys, the biggest in full ink', () => {
    const { container } = render(
      <WhereItWentTile
        breakdown={[row('groceries', 400), row('eating', 150)]}
        year={2026}
        onCategoryClick={vi.fn()}
      />,
    );

    const [first, second] = screen.getAllByRole('button');
    expect(first).toHaveTextContent('groceries');
    expect(first.firstElementChild).toHaveClass('bg-foreground');
    expect(second.firstElementChild).toHaveClass('bg-foreground/70');
    expect(container.querySelector('.bg-primary')).toBeNull();
  });
});
