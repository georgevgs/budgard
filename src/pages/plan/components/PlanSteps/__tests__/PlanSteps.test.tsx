import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanMonth } from '@/constants/budgetPlan';
import PlanSteps from '@/pages/plan/components/PlanSteps/PlanSteps';

const onLeave = vi.fn();
const onFinish = vi.fn();

const MONTH = {
  month: '2026-06-01',
  incomes: [],
  incomeReceived: 200_000,
  incomeExpected: 0,
  toSpend: { period: 'month', total: 140_000, left: 140_000 },
  thisWeek: { period: 'week', total: 35_000, left: 35_000 },
  allowance: { period: 'week' },
  allocations: [
    {
      allocation: { id: 'rent', name: 'Rent', kind: 'fixed' },
      planned: 60_000,
      spent: 0,
      funded: 0,
      left: 60_000,
      shortfall: 0,
    },
  ],
} as unknown as PlanMonth;

const renderSteps = (
  changes: Partial<ComponentProps<typeof PlanSteps>> = {},
) => {
  render(
    <MemoryRouter>
      <PlanSteps
        month={MONTH}
        format={(minor) => minor.toString()}
        income={<p>income content</p>}
        bills={<p>bills content</p>}
        savings={<p>savings content</p>}
        savingsNote="savings note"
        resultNote="result note"
        isIncomeEmpty={false}
        isSavingsValid={true}
        isBusy={false}
        leave={{ label: 'leave', isDisabled: false, onSelect: onLeave }}
        finish={{ label: 'finish', isDisabled: false, onSelect: onFinish }}
        {...changes}
      />
    </MemoryRouter>,
  );
};

const button = (name: string | RegExp) => screen.getByRole('button', { name });

const goNext = (times: number) => {
  Array.from({ length: times }).forEach(() =>
    fireEvent.click(button('fullPlan.start.next')),
  );
};

describe('PlanSteps', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'scrollTo').mockReturnValue(undefined);
  });

  it('starts on income, with the way out under it', () => {
    renderSteps();

    expect(screen.getByText('income content')).toBeInTheDocument();
    expect(screen.queryByText('bills content')).toBeNull();
    fireEvent.click(button('leave'));
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it('walks through every question and back', () => {
    renderSteps();

    goNext(1);
    expect(screen.getByText('bills content')).toBeInTheDocument();
    goNext(1);
    expect(screen.getByText('savings content')).toBeInTheDocument();
    expect(screen.getByText('savings note')).toBeInTheDocument();
    goNext(1);
    expect(screen.getByText('result note')).toBeInTheDocument();

    fireEvent.click(button('common.back'));
    expect(screen.getByText('savings content')).toBeInTheDocument();
    fireEvent.click(button('common.back'));
    expect(screen.getByText('bills content')).toBeInTheDocument();
    fireEvent.click(button('common.back'));
    expect(screen.getByText('income content')).toBeInTheDocument();
  });

  it('asks for an income before going on', () => {
    renderSteps({ isIncomeEmpty: true });

    expect(button('fullPlan.start.next')).toBeDisabled();
  });

  it('holds the savings step until its amounts are valid', () => {
    renderSteps({ isSavingsValid: false });

    goNext(2);

    expect(screen.getByText('savings content')).toBeInTheDocument();
    expect(button('fullPlan.start.next')).toBeDisabled();
  });

  it('returns to the question behind a line of the result', () => {
    renderSteps();

    goNext(3);
    fireEvent.click(button(/fullPlan\.groups\.bills\.name/));

    expect(screen.getByText('bills content')).toBeInTheDocument();
  });

  it('finishes once', () => {
    renderSteps();

    goNext(3);
    fireEvent.click(button('finish'));

    expect(onFinish).toHaveBeenCalledOnce();
  });

  it('cannot go back from the result while it is being written', () => {
    renderSteps({ isBusy: true });

    goNext(3);

    expect(button('common.back')).toBeDisabled();
  });
});
