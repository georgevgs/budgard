import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { SafeToSpendTile } from '@/pages/today/components/tiles/SafeToSpendTile';

// Bare translation keys hide whether the amount reaches the accessible name.
const spellOut = vi.hoisted(
  () => (key: string, params?: Record<string, unknown>) => {
    if (!params) {
      return key;
    }

    return `${key}(${Object.values(params).join('|')})`;
  },
);

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: spellOut, i18n: { language: 'en' } }),
}));

type Overrides = Partial<React.ComponentProps<typeof SafeToSpendTile>>;

const renderTile = (overrides: Overrides = {}) => {
  return render(
    <MemoryRouter>
      <SafeToSpendTile
        status="comfortable"
        safeToSpend={420}
        spentThisMonth={580}
        monthlyBudget={1000}
        timeProgress={60}
        typicalDay={24}
        daysRemaining={12}
        currency="EUR"
        period={null}
        {...overrides}
      />
    </MemoryRouter>,
  );
};

describe('SafeToSpendTile', () => {
  describe('on track', () => {
    it('shows the amount left with its label, accessible name and Plan link', () => {
      renderTile();

      expect(screen.getByText('today.tiles.safeToSpend')).not.toHaveClass(
        'tile-badge',
      );
      expect(screen.getByText('420')).toBeInTheDocument();
      expect(screen.getByRole('link')).toHaveAccessibleName(
        /today.tiles.safeToSpend.*420/,
      );
      expect(screen.getByRole('link')).toHaveAttribute('href', '/plan');
    });

    it('labels the status in an ink chip and explains the figure', () => {
      renderTile();

      expect(screen.getByText('today.chip.comfortable')).toHaveClass(
        'bg-foreground',
        'text-background',
      );
      expect(screen.getByText('today.tile.slabCaption')).toBeInTheDocument();
    });

    it('draws the plan used and a tick at the even pace for today', () => {
      renderTile();

      expect(
        screen.getByText(/today.tile.spentOfBudget\(580.*1.?000/),
      ).toBeInTheDocument();
      expect(screen.getByText('today.tile.daysLeft(12)')).toBeInTheDocument();
      expect(screen.getByTestId('pace-tick')).toHaveStyle({ left: '60%' });
      // Near-black in dark too, where the foreground would be white on white.
      expect(screen.getByTestId('pace-tick')).toHaveClass('dark:bg-background');
    });
  });

  describe('over budget', () => {
    const over: Overrides = { status: 'tight', safeToSpend: -200 };

    it('states the overspend once, as a badge, and shows its size', () => {
      renderTile(over);

      expect(
        screen.queryByText('today.tiles.safeToSpend'),
      ).not.toBeInTheDocument();
      expect(screen.getByText('today.tiles.overBudget')).toHaveClass(
        'tile-badge',
      );
      expect(screen.getByText('200')).toBeInTheDocument();
      expect(screen.queryByText(/-200/)).not.toBeInTheDocument();
      expect(screen.queryByText('today.chip.tight')).not.toBeInTheDocument();
      expect(screen.getByRole('link')).toHaveAccessibleName(
        /today.tiles.overBudget.*200/,
      );
    });

    it('fills the plan bar with what bills and savings took, not spending alone', () => {
      renderTile({ ...over, spentThisMonth: 900, monthlyBudget: 1000 });

      expect(
        screen.getByText(/today.tile.spentOfBudget\(1.?200.*1.?000/),
      ).toBeInTheDocument();
    });

    it('offers a recovery instead of the on-track caption', () => {
      renderTile(over);

      expect(screen.getByText(/today.recovery/)).toBeInTheDocument();
      expect(
        screen.queryByText('today.tile.slabCaption'),
      ).not.toBeInTheDocument();
    });
  });

  it('keeps the chip when the label does not already carry the status', () => {
    renderTile({ status: 'watchful' });

    expect(screen.getByText('today.chip.watchful')).toBeInTheDocument();
  });

  it('shows spending so far without a budget, and no plan bar', () => {
    renderTile({
      status: 'noBudget',
      safeToSpend: null,
      monthlyBudget: null,
    });

    expect(screen.getByText('today.spentSoFar')).toBeInTheDocument();
    expect(screen.getByText('580')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAccessibleName(/580/);
    expect(screen.queryByTestId('pace-tick')).not.toBeInTheDocument();
  });
});
