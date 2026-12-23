// The plan's optimistic writes against the real data reducer, for the reason
// given in rollbackRealReducer.test.tsx: updaters run lazily, and an undo that
// read its previous value too early would pass against eager setters.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useEffect, useMemo, useReducer, type ReactNode } from 'react';
import {
  dataReducer,
  EMPTY_DATA,
  createSetters,
  type DataState,
} from '@/common/hooks/data/dataReducer';
import type { AllocationSave } from '@/common/hooks/dataOps/useAllocationOps';
import type { StarterPlan } from '@/pages/plan/utils/starterPlan';
import type { PlanAllocation, PlanBooks } from '@/types/BudgetPlan';
import type { Category } from '@/types/Category';
import type { RecurringExpense } from '@/types/RecurringExpense';

vi.mock('@/common/contexts/AuthContext', () => ({
  useAuth: () => ({ userId: 'u1' }),
}));
vi.mock('@/common/hooks/useToast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));
vi.mock('@/common/hooks/dataOps/useShowErrorToast', () => ({
  useShowErrorToast: () => vi.fn(),
}));
vi.mock('@/config/sentry', () => ({ captureException: vi.fn() }));

const service = vi.hoisted(() => ({
  createAllocations: vi.fn(),
  createPaymentSource: vi.fn(),
  createPlan: vi.fn(),
  deleteFundings: vi.fn(),
  upsertFundings: vi.fn(),
  linkToAllocation: vi.fn(),
  updateAllocation: vi.fn(),
}));
vi.mock('@/common/api/dataService', () => ({ dataService: service }));

const harness = await vi.hoisted(async () => {
  const { createContext } = await import('react');

  return {
    SettersContext: createContext<object>({}),
    BooksContext: createContext<unknown>(null),
    initial: null as unknown,
    state: null as unknown,
  };
});

vi.mock('@/common/contexts/DataContext', async () => {
  const { useContext } = await import('react');

  return {
    useDataActions: () => useContext(harness.SettersContext),
    usePlanBooksOrNull: () => useContext(harness.BooksContext),
  };
});

import { useAllocationOps } from '@/common/hooks/dataOps/useAllocationOps';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import { usePlanReviewOps } from '@/common/hooks/dataOps/usePlanReviewOps';
import { useDataActions } from '@/common/contexts/DataContext';

const FUN = {
  id: 'fun',
  user_id: 'u1',
  name: 'Going out',
  icon: null,
  kind: 'flexible',
  cadence: 'monthly',
  amount_minor: 20_000,
  payment_source_id: null,
  opening_minor: 0,
  starts_on: '2026-12-01',
  target_minor: null,
  target_date: null,
  position: 0,
  is_archived: false,
  created_at: '2026-12-01',
} satisfies PlanAllocation;

const BOOKS = {
  plan: { id: 'plan', is_enabled: true },
  sources: [],
  allocations: [FUN],
  fundings: [],
  snapshots: [],
} as unknown as PlanBooks;

const FOOD = { id: 'food', allocation_id: 'other' } as unknown as Category;
const RENT = { id: 'rent', allocation_id: null } as unknown as RecurringExpense;

const Harness = ({ children }: { children: ReactNode }) => {
  const [state, dispatch] = useReducer(
    dataReducer,
    harness.initial as DataState,
  );
  const setters = useMemo(() => createSetters(dispatch), []);

  useEffect(() => {
    harness.state = state;
  }, [state]);

  return (
    <harness.SettersContext.Provider value={setters}>
      <harness.BooksContext.Provider value={state.planBooks}>
        {children}
      </harness.BooksContext.Provider>
    </harness.SettersContext.Provider>
  );
};

const renderOps = (planBooks: PlanBooks | null) => {
  harness.initial = {
    ...EMPTY_DATA,
    planBooks,
    categories: [FOOD],
    recurringExpenses: [RENT],
  };

  return renderHook(
    () => ({
      ...useAllocationOps(),
      ...usePlanOps(),
      ...usePlanReviewOps(),
      actions: useDataActions(),
    }),
    { wrapper: Harness },
  );
};

const currentState = (): DataState => harness.state as DataState;
const shownBooks = (): PlanBooks => {
  const { planBooks } = currentState();
  if (null === planBooks) {
    throw new Error('No plan on screen');
  }

  return planBooks;
};

const amountsOf = (id: string): number[] =>
  shownBooks()
    .allocations.filter((item) => id === item.id)
    .map((item) => item.amount_minor);

const saveOf = (
  amount: number,
  fields: Partial<AllocationSave> = {},
): AllocationSave => {
  const { id, user_id: _owner, created_at: _created, ...draft } = FUN;

  return {
    id,
    isNew: false,
    draft: { ...draft, amount_minor: amount },
    newSource: null,
    categoryIds: [],
    billIds: [],
    removedCategoryIds: [],
    removedBillIds: [],
    ...fields,
  };
};

type Answer = { resolve: (value: unknown) => void; reject: () => void };

const holdAnswers = (method: { mockImplementation: (fn: never) => void }) => {
  const answers: Answer[] = [];
  method.mockImplementation(
    (() =>
      new Promise((resolve, reject) => {
        answers.push({ resolve, reject: () => reject(new Error('network')) });
      })) as never,
  );

  return answers;
};

const STARTER = {
  allocations: [{ ...FUN, id: 'everyday' }],
  billLinks: [{ allocationId: 'everyday', ids: ['rent'] }],
} as unknown as StarterPlan;

describe('plan writes against the real reducer', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    service.linkToAllocation.mockResolvedValue(undefined);
  });

  it('takes an allocation off the plan at once, a failure puts it back', async () => {
    const answers = holdAnswers(service.updateAllocation);
    const { result } = renderOps(BOOKS);
    const isArchived = () => shownBooks().allocations[0].is_archived;

    await act(async () => {
      result.current.handleAllocationArchive(FUN).catch(() => undefined);
    });
    expect(isArchived()).toBe(true);
    expect(service.updateAllocation).toHaveBeenCalledWith(
      { is_archived: true },
      'fun',
      'u1',
    );
    await act(async () => answers[0].reject());
    expect(isArchived()).toBe(false);

    await act(async () => {
      void result.current.handleAllocationArchive(FUN);
    });
    await act(async () => answers[1].resolve(FUN));
    expect(isArchived()).toBe(true);
  });

  describe('a transfer ticked and unticked before the first answer', () => {
    const DRAFT = {
      allocation_id: 'car',
      month: '2026-12-01',
      amount_minor: 100,
    };
    const SAVED = { ...DRAFT, id: 'saved', user_id: 'u1' };
    const shownIds = () => shownBooks().fundings.map((row) => row.id);

    const tickAndUntick = async () => {
      const ticks = holdAnswers(service.upsertFundings);
      const unticks = holdAnswers(service.deleteFundings);
      const { result } = renderOps(BOOKS);
      await act(async () => {
        result.current.handleFund([DRAFT]).catch(() => undefined);
      });
      await act(async () => {
        result.current
          .handleUnfund(DRAFT.month, [DRAFT.allocation_id])
          .catch(() => undefined);
      });

      return { ticks, unticks };
    };

    it('stays unticked, and the server hears them in order', async () => {
      const { ticks, unticks } = await tickAndUntick();
      expect(service.deleteFundings).not.toHaveBeenCalled();

      await act(async () => ticks[0].resolve([SAVED]));
      expect(shownIds()).toEqual([]);
      expect(service.deleteFundings).toHaveBeenCalledTimes(1);
      await act(async () => unticks[0].resolve(undefined));
      expect(shownIds()).toEqual([]);
    });

    it('shows the saved tick again when only the untick fails', async () => {
      const { ticks, unticks } = await tickAndUntick();
      await act(async () => ticks[0].resolve([SAVED]));
      await act(async () => unticks[0].reject());

      expect(shownIds()).toEqual(['saved']);
    });

    it('stays unticked when both fail', async () => {
      const { ticks, unticks } = await tickAndUntick();
      await act(async () => ticks[0].reject());
      await act(async () => unticks[0].reject());

      expect(shownIds()).toEqual([]);
    });
  });

  it('takes a whole transfer back at once, a failure puts it back', async () => {
    const answers = holdAnswers(service.deleteFundings);
    const fundings = ['car', 'trip', 'rent'].map((id) => ({
      id,
      user_id: 'u1',
      allocation_id: id,
      month: '2026-12-01',
      amount_minor: 100,
    }));
    const { result } = renderOps({ ...BOOKS, fundings });
    const shownIds = () =>
      shownBooks()
        .fundings.map((row) => row.id)
        .sort();

    await act(async () => {
      result.current
        .handleUnfund('2026-12-01', ['car', 'trip'])
        .catch(() => undefined);
    });
    expect(shownIds()).toEqual(['rent']);
    expect(service.deleteFundings).toHaveBeenCalledWith(
      ['car', 'trip'],
      '2026-12-01',
      'u1',
    );

    await act(async () => answers[0].reject());
    expect(shownIds()).toEqual(['car', 'rent', 'trip']);
  });

  it('shows an edit at once and puts everything back when it fails', async () => {
    const answers = holdAnswers(service.updateAllocation);
    const { result } = renderOps(BOOKS);

    await act(async () => {
      result.current
        .handleAllocationSave(
          saveOf(21_000, { categoryIds: ['food'], billIds: ['rent'] }),
        )
        .catch(() => undefined);
    });
    expect(amountsOf('fun')).toEqual([21_000]);
    expect(currentState().categories[0].allocation_id).toBe('fun');

    await act(async () => answers[0].reject());
    expect(shownBooks().allocations).toEqual([FUN]);
    expect(currentState().categories[0].allocation_id).toBe('other');
    expect(currentState().recurringExpenses[0].allocation_id).toBeNull();
  });

  it('keeps a newer edit when an older one fails', async () => {
    const answers = holdAnswers(service.updateAllocation);
    const { result } = renderOps(BOOKS);

    await act(async () => {
      result.current
        .handleAllocationSave(saveOf(21_000))
        .catch(() => undefined);
    });
    await act(async () => {
      result.current
        .handleAllocationSave(saveOf(22_000))
        .catch(() => undefined);
    });
    await act(async () => answers[0].reject());

    expect(amountsOf('fun')).toEqual([22_000]);
  });

  it('takes a new allocation and its new account back out when it fails', async () => {
    const source = { id: 'pot', name: 'Bills pot' };
    service.createPaymentSource.mockResolvedValue(source);
    const answers = holdAnswers(service.createAllocations);
    const { result } = renderOps(BOOKS);

    await act(async () => {
      result.current
        .handleAllocationSave(
          saveOf(4000, { id: 'car', isNew: true, newSource: source }),
        )
        .catch(() => undefined);
    });
    expect(amountsOf('car')).toEqual([4000]);
    expect(shownBooks().sources).toHaveLength(1);

    await act(async () => answers[0].reject());
    expect(currentState().planBooks).toEqual(BOOKS);
  });

  it('shows a gone through plan at once, a failure puts it back', async () => {
    service.createAllocations.mockResolvedValue([]);
    const answers = holdAnswers(service.updateAllocation);
    const { result } = renderOps(BOOKS);

    await act(async () => {
      result.current
        .handlePlanReview({
          updated: [{ id: 'fun', amount_minor: 21_000 }],
          created: [{ ...FUN, id: 'new' }],
          billLinks: [{ allocationId: 'new', ids: ['rent'] }],
        })
        .catch(() => undefined);
    });
    expect(amountsOf('fun')).toEqual([21_000]);
    expect(amountsOf('new')).toEqual([20_000]);
    expect(currentState().recurringExpenses[0].allocation_id).toBe('new');
    expect(service.updateAllocation).toHaveBeenCalledWith(
      { amount_minor: 21_000 },
      'fun',
      'u1',
    );

    await act(async () => answers[0].reject());
    expect(shownBooks().allocations).toEqual([FUN]);
    expect(currentState().recurringExpenses[0].allocation_id).toBeNull();
  });

  it('shows a new plan at once and goes back to none when it fails', async () => {
    const answers = holdAnswers(service.createAllocations);
    const { result } = renderOps(null);

    act(() => {
      result.current.handlePlanStart('EUR', STARTER).catch(() => undefined);
    });
    expect(shownBooks().plan.is_enabled).toBe(true);
    expect(currentState().recurringExpenses[0].allocation_id).toBe('everyday');

    await act(async () => answers[0].reject());
    expect(currentState().planBooks).toBeNull();
    expect(currentState().recurringExpenses[0].allocation_id).toBeNull();
  });

  it('keeps a started plan when an older read lands before it is saved', async () => {
    service.createAllocations.mockResolvedValue([]);
    const answers = holdAnswers(service.createPlan);
    const { result } = renderOps(null);

    await act(async () => {
      void result.current.handlePlanStart('EUR', STARTER);
    });
    act(() => {
      result.current.actions.setPlanBooks(null);
      result.current.actions.setRecurringExpenses([RENT]);
    });
    await act(async () =>
      answers[0].resolve({ id: 'saved-plan', is_enabled: true }),
    );

    expect(shownBooks().plan.id).toBe('saved-plan');
    expect(amountsOf('everyday')).toEqual([20_000]);
    expect(currentState().recurringExpenses[0].allocation_id).toBe('everyday');
  });
});
