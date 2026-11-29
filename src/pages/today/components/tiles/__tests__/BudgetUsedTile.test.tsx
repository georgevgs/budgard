import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { BudgetUsedTile } from '@/pages/today/components/tiles/BudgetUsedTile';

type Overrides = Partial<React.ComponentProps<typeof BudgetUsedTile>>;

const renderTile = (overrides: Overrides = {}) => {
  return render(
    <MemoryRouter>
      <BudgetUsedTile
        allowance={46}
        spentToday={7.8}
        currency="EUR"
        isWide={false}
        {...overrides}
      />
    </MemoryRouter>,
  );
};

describe('BudgetUsedTile, left for today', () => {
  it('shows what today can still take against the daily allowance', () => {
    renderTile();

    expect(screen.getByText('today.tiles.budgetUsed')).toBeInTheDocument();
    expect(screen.getByText(/38[.,]20/)).toBeInTheDocument();
    expect(screen.getByText('today.tile.ofDaily')).toBeInTheDocument();
  });

  it('states the size of an overspend in words, never a negative', () => {
    renderTile({ spentToday: 60 });

    expect(screen.getByText('today.tiles.overToday')).toBeInTheDocument();
    expect(screen.getByText(/14[.,]00/)).toBeInTheDocument();
    expect(screen.queryByText(/-14/)).not.toBeInTheDocument();
  });

  it('states what today cost when there is no allowance', () => {
    renderTile({ allowance: null, spentToday: 12 });

    expect(screen.getByText(/12[.,]00/)).toBeInTheDocument();
    expect(screen.getByText('today.tile.spentToday')).toBeInTheDocument();
  });

  it('draws its ring in ink, never the accent', () => {
    const { container } = renderTile();

    expect(container.querySelector('.stroke-foreground')).not.toBeNull();
    expect(container.querySelector('.stroke-primary')).toBeNull();
  });
});
