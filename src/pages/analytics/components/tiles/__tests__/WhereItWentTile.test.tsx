import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { WhereItWentTile } from '@/pages/analytics/components/tiles/WhereItWentTile';
import type { CategoryRow } from '@/pages/analytics/hooks/useAnalyticsData';

vi.mock('@/common/contexts/DataContext', () => ({
  useDataConfig: () => ({ defaultCurrency: 'EUR' }),
  useCategoryBudgetsData: () => [
    { id: 'b1', category_id: 'eating', monthly_amount: 120 },
  ],
}));

const row = (id: string, amount: number, thisMonth: number): CategoryRow => ({
  id,
  name: id,
  color: '#ff8300',
  icon: null,
  amount,
  monthlyAmounts: [thisMonth, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
});

const renderTile = (eatingThisMonth: number, monthIndex: number | null) => {
  return render(
    <MemoryRouter>
      <WhereItWentTile
        breakdown={[
          row('groceries', 400, 300),
          row('eating', 150, eatingThisMonth),
        ]}
        year={2026}
        currentMonthIndex={monthIndex}
        onCategoryClick={vi.fn()}
      />
    </MemoryRouter>,
  );
};

describe('WhereItWentTile', () => {
  it('draws the composition in greys, never a category hue', () => {
    const { container } = renderTile(100, 0);

    expect(container.querySelector('.bg-primary')).toBeNull();
    expect(container.querySelectorAll('.bg-foreground').length).toBeGreaterThan(
      0,
    );
  });

  it('picks out only the category past its budget this month in orange', () => {
    const { container } = renderTile(148, 0);

    expect(container.querySelectorAll('.bg-primary')).toHaveLength(2);
    expect(screen.getByText('eating')).toHaveClass('font-[650]');
    expect(screen.getByText('groceries')).toHaveClass('font-medium');
  });

  it('marks nothing when the year on screen is not the current one', () => {
    const { container } = renderTile(148, null);

    expect(container.querySelector('.bg-primary')).toBeNull();
  });
});
