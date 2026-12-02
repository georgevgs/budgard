import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MonthlyDecisionCard } from '@/pages/plan/components/MonthlyDecisionCard';
import type { MonthlyPosition } from '@/constants/monthlyPosition';

describe('MonthlyDecisionCard', () => {
  it('does not claim bills are covered when none are due', () => {
    renderCard({ committed: 0 });

    expect(
      screen.getByText('plan.decision.body.readyNothingDue'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('plan.decision.body.ready'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'plan.decision.committedAction' }),
    ).not.toBeInTheDocument();
  });

  it('links what is due to the timeline when bills are still to go out', () => {
    renderCard({ committed: 120 });

    expect(screen.getByText('plan.decision.body.ready')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'plan.decision.committedAction' }),
    ).toHaveAttribute('href', '#plan-timeline');
  });
});

const renderCard = ({ committed }: { committed: number }) => {
  const decision: MonthlyPosition = {
    state: 'ready',
    available: 1000,
    spent: 100,
    committed,
    savingsReserve: 0,
  };

  return render(
    <MemoryRouter>
      <MonthlyDecisionCard
        decision={decision}
        monthlyBudget={1500}
        currency="EUR"
        onOpenDetails={vi.fn()}
        onShowCommitted={vi.fn()}
      />
    </MemoryRouter>,
  );
};
