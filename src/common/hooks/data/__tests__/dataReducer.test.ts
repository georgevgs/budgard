import { describe, expect, it } from 'vitest';
import {
  dataReducer,
  EMPTY_DATA,
  toSnapshot,
  type DataState,
} from '@/common/hooks/data/dataReducer';
import type { DataSnapshot } from '@/constants/dataCache';
import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';

const expense = (id: string): Expense =>
  ({ id, amount: 1, description: id, date: '2026-08-01' }) as Expense;

const snapshot = (over: Partial<DataSnapshot> = {}): DataSnapshot =>
  ({
    categories: [],
    expenses: [expense('a')],
    incomes: [],
    recurringExpenses: [],
    recurringIncomes: [],
    tags: [],
    templates: [],
    categoryBudgets: [],
    monthlyBudget: 1500,
    defaultCurrency: 'EUR',
    defaultSavingsPct: null,
    dailyReminderHour: null,
    notificationPreferences: {},
    secondaryLoaded: true,
    ...over,
  }) as DataSnapshot;

describe('set', () => {
  it('replaces one field and leaves the rest alone', () => {
    const next = dataReducer(EMPTY_DATA, {
      type: 'set',
      key: 'expenses',
      value: [expense('a')] as never,
    });

    expect(next.expenses).toHaveLength(1);
    expect(next.categories).toBe(EMPTY_DATA.categories);
  });

  // The dataOps hooks pass functional updates for optimistic writes and have
  // to keep being able to.
  it('accepts a functional update', () => {
    const start = { ...EMPTY_DATA, expenses: [expense('a')] };

    const next = dataReducer(start, {
      type: 'set',
      key: 'expenses',
      value: ((previous: Expense[]) => [...previous, expense('b')]) as never,
    });

    expect(next.expenses.map((row) => row.id)).toEqual(['a', 'b']);
  });

  // A refetch returning an identical array still produces a new reference.
  // Without the bail-out, every consumer of that slice re-renders for a fetch
  // that changed nothing.
  it('returns the same state when the value did not move', () => {
    const rows = [expense('a')];
    const start = { ...EMPTY_DATA, expenses: rows };

    const next = dataReducer(start, {
      type: 'set',
      key: 'expenses',
      value: rows as never,
    });

    expect(next).toBe(start);
  });

  it('still produces a new state object when it did move', () => {
    const start = { ...EMPTY_DATA, expenses: [expense('a')] };

    const next = dataReducer(start, {
      type: 'set',
      key: 'expenses',
      value: [expense('b')] as never,
    });

    expect(next).not.toBe(start);
  });

  it('returns the same state when a refetch brings equal rows in new objects', () => {
    const start = { ...EMPTY_DATA, expenses: [expense('a'), expense('b')] };

    const next = dataReducer(start, {
      type: 'set',
      key: 'expenses',
      value: [expense('a'), expense('b')] as never,
    });

    expect(next).toBe(start);
  });

  it('keeps the identity of the rows that did not change', () => {
    const start = { ...EMPTY_DATA, expenses: [expense('a'), expense('b')] };
    const changed = { ...expense('b'), amount: 5 };

    const next = dataReducer(start, {
      type: 'set',
      key: 'expenses',
      value: [expense('a'), changed] as never,
    });

    expect(next).not.toBe(start);
    expect(next.expenses[0]).toBe(start.expenses[0]);
    expect(next.expenses[1]).toBe(changed);
  });

  it('does not compare a field that is not a row array', () => {
    const start = { ...EMPTY_DATA, loadedOptionalDomains: ['templates'] };

    const next = dataReducer(start, {
      type: 'set',
      key: 'loadedOptionalDomains',
      value: ['templates'],
    });

    expect(next).not.toBe(start);
  });
});

describe('hydrate', () => {
  it('applies everything the snapshot holds and marks the layer ready', () => {
    const next = dataReducer(EMPTY_DATA, {
      type: 'hydrate',
      snapshot: snapshot(),
    });

    expect(next.expenses).toHaveLength(1);
    expect(next.monthlyBudget).toBe(1500);
    expect(next.isInitialized).toBe(true);
    expect(next.isSecondaryLoaded).toBe(true);
  });

  // Hydrating a snapshot taken before the deferred stage finished must not
  // claim that stage is done, or those views flash empty instead of loading.
  it('does not claim the deferred stage finished when it had not', () => {
    const next = dataReducer(EMPTY_DATA, {
      type: 'hydrate',
      snapshot: snapshot({ secondaryLoaded: false }),
    });

    expect(next.isInitialized).toBe(true);
    expect(next.isSecondaryLoaded).toBe(false);
  });

  it('never writes the snapshot flag in as data', () => {
    const next = dataReducer(EMPTY_DATA, {
      type: 'hydrate',
      snapshot: snapshot(),
    });

    expect('secondaryLoaded' in next).toBe(false);
  });
});

describe('reset', () => {
  // The reason the reducer exists. The sign-out reset used to be a hand-written
  // list of twenty setter calls that had to be audited against the state shape
  // every time a field was added. Now it cannot drift, because it is the shape.
  it('leaves nothing of the previous account behind', () => {
    const loaded: DataState = {
      ...EMPTY_DATA,
      expenses: [expense('a')],
      monthlyBudget: 1500,
      defaultCurrency: 'GBP',
      isInitialized: true,
      isSecondaryLoaded: true,
      historyStatus: 'ready',
    };

    expect(dataReducer(loaded, { type: 'reset' })).toEqual(EMPTY_DATA);
  });

  it('clears every field the state declares, with nothing exempt', () => {
    const dirty = Object.fromEntries(
      Object.keys(EMPTY_DATA).map((key) => [key, 'dirty']),
    ) as unknown as DataState;

    const next = dataReducer(dirty, { type: 'reset' });

    for (const key of Object.keys(EMPTY_DATA)) {
      expect(next[key as keyof DataState]).not.toBe('dirty');
    }
  });
});

describe('applyPrimary', () => {
  it('commits the first fetch stage in one go', () => {
    const next = dataReducer(EMPTY_DATA, {
      type: 'applyPrimary',
      values: {
        expenses: [expense('a')],
        monthlyBudget: 900,
        isInitialized: true,
      },
    });

    expect(next.expenses).toHaveLength(1);
    expect(next.monthlyBudget).toBe(900);
    expect(next.isInitialized).toBe(true);
    expect(next.incomes).toEqual([]);
  });

  it('returns the same state when the values equal what the state holds', () => {
    const category = (): Category =>
      ({ id: 'c1', name: 'Food', color: '#fff' }) as Category;
    const start: DataState = {
      ...EMPTY_DATA,
      categories: [category()],
      monthlyBudget: 900,
      isInitialized: true,
    };

    const next = dataReducer(start, {
      type: 'applyPrimary',
      values: {
        categories: [category()],
        monthlyBudget: 900,
        isInitialized: true,
      },
    });

    expect(next).toBe(start);
  });

  it('keeps the identity of unchanged rows when another value moved', () => {
    const category = (): Category =>
      ({ id: 'c1', name: 'Food', color: '#fff' }) as Category;
    const start: DataState = {
      ...EMPTY_DATA,
      categories: [category()],
      monthlyBudget: 900,
    };

    const next = dataReducer(start, {
      type: 'applyPrimary',
      values: { categories: [category()], monthlyBudget: 1000 },
    });

    expect(next).not.toBe(start);
    expect(next.monthlyBudget).toBe(1000);
    expect(next.categories).toBe(start.categories);
  });
});

describe('history status', () => {
  it('stays out of the persisted snapshot', () => {
    const snapshot = toSnapshot({ ...EMPTY_DATA, historyStatus: 'error' });

    expect('historyStatus' in snapshot).toBe(false);
  });

  it('does not come back from a hydrated snapshot', () => {
    const next = dataReducer(
      { ...EMPTY_DATA, historyStatus: 'error' },
      { type: 'hydrate', snapshot: toSnapshot(EMPTY_DATA) },
    );

    expect(next.historyStatus).toBe('error');
  });
});

describe('persisted snapshot', () => {
  // Changing this list changes the stored format, read the CACHE_SCHEMA rules
  // in dataCache.ts first.
  it('persists exactly the documented snapshot keys', () => {
    expect(Object.keys(toSnapshot(EMPTY_DATA)).sort()).toEqual([
      'categories',
      'categoryBudgets',
      'dailyReminderHour',
      'defaultCurrency',
      'defaultSavingsPct',
      'expenses',
      'incomes',
      'loadedOptionalDomains',
      'monthlyBudget',
      'notificationPreferences',
      'recurringExpenses',
      'recurringIncomes',
      'secondaryLoaded',
      'tags',
      'templates',
    ]);
  });

  it('restores every persisted field it saved', () => {
    const state: DataState = {
      categories: [{ id: 'c1', name: 'Food', color: '#fff' } as Category],
      expenses: [expense('e1')],
      incomes: [expense('i1')],
      recurringExpenses: [{ id: 'r1' } as DataState['recurringExpenses'][0]],
      recurringIncomes: [{ id: 'r2' } as DataState['recurringIncomes'][0]],
      tags: [{ id: 't1' } as DataState['tags'][0]],
      templates: [{ id: 'm1' } as DataState['templates'][0]],
      categoryBudgets: [{ id: 'b1' } as DataState['categoryBudgets'][0]],
      monthlyBudget: 1200,
      defaultCurrency: 'GBP',
      defaultSavingsPct: 15,
      dailyReminderHour: 9,
      notificationPreferences: { bill_reminders: true },
      loadedOptionalDomains: ['templates'],
      isInitialized: true,
      isSecondaryLoaded: true,
      historyStatus: 'idle',
      hasBootLoadError: false,
    };

    const restored = dataReducer(EMPTY_DATA, {
      type: 'hydrate',
      snapshot: toSnapshot(state),
    });

    expect(restored).toEqual(state);
  });
});
