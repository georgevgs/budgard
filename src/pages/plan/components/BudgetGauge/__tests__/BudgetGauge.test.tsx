import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import BudgetGauge from '@/pages/plan/components/BudgetGauge/BudgetGauge';

describe('BudgetGauge', () => {
  it('names what is left of the budget for assistive tech', () => {
    render(<BudgetGauge left={842} budget={2000} currency="EUR" />);

    expect(
      screen.getByRole('img', { name: /plan\.gauge\.leftAria/ }),
    ).toBeInTheDocument();
  });

  it('fills the used share of the ring in the brand fill', () => {
    const { container } = render(
      <BudgetGauge left={500} budget={2000} currency="EUR" />,
    );
    const used = container.querySelector('.stroke-primary');

    expect(used).toHaveAttribute('stroke-dasharray', '75 100');
  });

  it('draws no fill when nothing is used, and a full ring past the plan', () => {
    const { container, rerender } = render(
      <BudgetGauge left={2000} budget={2000} currency="EUR" />,
    );

    expect(container.querySelector('.stroke-primary')).toBeNull();

    rerender(<BudgetGauge left={-120} budget={2000} currency="EUR" />);

    expect(container.querySelector('.stroke-primary')).toHaveAttribute(
      'stroke-dasharray',
      '100 100',
    );
    expect(
      screen.getByRole('img', { name: /plan\.gauge\.overAria/ }),
    ).toBeInTheDocument();
  });
});
