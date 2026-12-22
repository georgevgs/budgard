import type { Category } from '@/types/Category';
import type { Expense } from '@/types/Expense';
import type { RecurringExpense } from '@/types/RecurringExpense';
import type { Tag } from '@/types/Tag';
import type { ExpenseTemplate } from '@/types/ExpenseTemplate';
import type { CategoryBudget } from '@/types/CategoryBudget';
import type { PlanBooks } from '@/types/BudgetPlan';
import type { NotificationPreferences } from '@/types/Budget';
import type { DataSnapshot } from '@/constants/dataCache';
import { reuseUnchangedRows } from '@/common/contexts/dataContextHelpers';

// One shape for the whole data layer, replacing twenty-one separate useState
// calls.
//
// The point is not fewer variables — it is that the three things this layer
// actually does to its state are now three named transitions instead of
// twenty-odd setter calls scattered across a fetch, an effect and a render-
// time adjust. "Hydrate from the snapshot", "clear on sign-out" and "apply
// what the first fetch returned" were each spelled out longhand in a
// different place, which is how they drifted apart: the sign-out reset had
// to be audited by hand against the state list every time a field was added,
// and twice it was not.

export type HistoryStatus = 'idle' | 'loading' | 'ready' | 'error';

export type DataState = {
  categories: Category[];
  expenses: Expense[];
  incomes: Expense[];
  recurringExpenses: RecurringExpense[];
  recurringIncomes: RecurringExpense[];
  tags: Tag[];
  templates: ExpenseTemplate[];
  categoryBudgets: CategoryBudget[];
  planBooks: PlanBooks | null;
  monthlyBudget: number | null;
  defaultCurrency: string;
  defaultSavingsPct: number | null;
  dailyReminderHour: number | null;
  notificationPreferences: NotificationPreferences;
  loadedOptionalDomains: string[];
  isInitialized: boolean;
  // Sticky once true, flips false only on the sign-out reset, never on a
  // background refetch, so Plan does not blank on a foreground refresh.
  isSecondaryLoaded: boolean;
  // Where the pre-cutoff request stands. Only `ready` means the older tail is
  // present, so a failed request cannot masquerade as an empty history.
  historyStatus: HistoryStatus;
  // The first server read failed with no cached snapshot to show instead.
  hasBootLoadError: boolean;
};

// Every collection empty, every scalar at its default. This is also the
// sign-out state, which is the point: the reset can no longer fall out of step
// with the field list, because it *is* the field list.
export const EMPTY_DATA: DataState = {
  categories: [],
  expenses: [],
  incomes: [],
  recurringExpenses: [],
  recurringIncomes: [],
  tags: [],
  templates: [],
  categoryBudgets: [],
  planBooks: null,
  monthlyBudget: null,
  defaultCurrency: 'EUR',
  defaultSavingsPct: null,
  notificationPreferences: {},
  loadedOptionalDomains: [],
  dailyReminderHour: null,
  isInitialized: false,
  isSecondaryLoaded: false,
  historyStatus: 'idle',
  hasBootLoadError: false,
};

// Where each field belongs. `rows` and `values` are persisted in the local
// snapshot, `status` describes the session or the fetch and is never stored.
// A new DataState field fails typecheck until it is placed here.
type FieldGroup = 'rows' | 'values' | 'status';

const FIELD_GROUPS = {
  categories: 'rows',
  expenses: 'rows',
  incomes: 'rows',
  recurringExpenses: 'rows',
  recurringIncomes: 'rows',
  tags: 'rows',
  templates: 'rows',
  categoryBudgets: 'rows',
  planBooks: 'values',
  monthlyBudget: 'values',
  defaultCurrency: 'values',
  defaultSavingsPct: 'values',
  dailyReminderHour: 'values',
  notificationPreferences: 'values',
  loadedOptionalDomains: 'values',
  isInitialized: 'status',
  isSecondaryLoaded: 'status',
  historyStatus: 'status',
  hasBootLoadError: 'status',
} satisfies Record<keyof DataState, FieldGroup>;

type KeysInGroup<Group extends FieldGroup> = {
  [Key in keyof DataState]: (typeof FIELD_GROUPS)[Key] extends Group
    ? Key
    : never;
}[keyof DataState];

type PersistedKey = KeysInGroup<'rows' | 'values'>;

// A value or an updater, matching what a useState setter accepts — the
// dataOps hooks pass functional updates for optimistic writes and must keep
// being able to.
export type Updater<T> = T | ((previous: T) => T);

// A union over the keys rather than `key: keyof DataState`, so the value is
// checked against the field it is being written to. Without this every setter
// collapses to the same signature and the type system stops helping.
type SetAction = {
  [K in keyof DataState]: {
    type: 'set';
    key: K;
    value: Updater<DataState[K]>;
  };
}[keyof DataState];

// The setter surface consumers see, derived from the state shape so a new
// field cannot be added without its setter appearing.
export type DataSetters = {
  [K in keyof DataState as `set${Capitalize<K>}`]: (
    value: Updater<DataState[K]>,
  ) => void;
};

export type DataAction =
  // One field, from a consumer's setter. The generic case.
  | SetAction
  // Everything the locally cached snapshot holds, in one commit.
  | { type: 'hydrate'; snapshot: DataSnapshot }
  // Sign-out. Nothing survives it.
  | { type: 'reset' }
  // What the first stage of a boot fetch returned.
  | { type: 'applyPrimary'; values: Partial<DataState> };

export const dataReducer = (
  state: DataState,
  action: DataAction,
): DataState => {
  if (action.type === 'reset') {
    return EMPTY_DATA;
  }

  if (action.type === 'hydrate') {
    return {
      ...state,
      ...pickSnapshotFields(action.snapshot),
      isInitialized: true,
      isSecondaryLoaded: action.snapshot.secondaryLoaded,
    };
  }

  if (action.type === 'applyPrimary') {
    return applyPrimaryValues(state, action.values);
  } else {
    return applySet(state, action);
  }
};

const applySet = (state: DataState, action: SetAction): DataState => {
  // The one cast in here. A mapped-key union cannot be narrowed to a single
  // K by the compiler, so the read and write are widened locally, the
  // boundary above and the setters below stay fully checked.
  const key = action.key as keyof DataState;
  const previous = state[key] as unknown;
  const next = keepUnchangedRows(
    key,
    previous,
    resolve(action.value as Updater<unknown>, previous),
  );
  // Bail out when nothing moved. A refetch that returns an identical array
  // still produces a new reference, and without this every consumer of that
  // slice re-renders for a fetch that changed nothing.
  if (next === previous) {
    return state;
  } else {
    return { ...state, [key]: next };
  }
};

const keysInGroups = (
  groups: ReadonlyArray<FieldGroup>,
): Array<keyof DataState> =>
  (Object.keys(FIELD_GROUPS) as Array<keyof DataState>).filter((key) =>
    groups.includes(FIELD_GROUPS[key]),
  );

const ROW_KEYS = keysInGroups(['rows']);

const keepUnchangedRows = (
  key: keyof DataState,
  previous: unknown,
  next: unknown,
): unknown => {
  if (ROW_KEYS.includes(key)) {
    return reuseUnchangedRows(
      previous as Array<{ id: string }>,
      next as Array<{ id: string }>,
    );
  } else if ('planBooks' === key) {
    return keepEqualBooks(previous, next);
  } else {
    return next;
  }
};

const keepEqualBooks = (previous: unknown, next: unknown): unknown => {
  if (JSON.stringify(previous) === JSON.stringify(next)) {
    return previous;
  } else {
    return next;
  }
};

const applyPrimaryValues = (
  state: DataState,
  values: Partial<DataState>,
): DataState => {
  const keys = Object.keys(values) as Array<keyof DataState>;
  const next = keys.reduce<DataState>(
    (merged, key) => ({
      ...merged,
      [key]: keepUnchangedRows(key, state[key], values[key]),
    }),
    state,
  );
  if (keys.every((key) => next[key] === state[key])) {
    return state;
  } else {
    return next;
  }
};

const resolve = <T>(value: Updater<T>, previous: T): T => {
  if (typeof value === 'function') {
    return (value as (previous: T) => T)(previous);
  }

  return value;
};

// The snapshot carries a `secondaryLoaded` flag alongside the data, so it is
// not spread wholesale — that flag is state, not a collection, and belongs to
// the transition rather than to the payload.
const pickSnapshotFields = (
  snapshot: DataSnapshot,
): Pick<DataState, PersistedKey> => ({
  categories: snapshot.categories,
  expenses: snapshot.expenses,
  incomes: snapshot.incomes,
  recurringExpenses: snapshot.recurringExpenses,
  recurringIncomes: snapshot.recurringIncomes,
  tags: snapshot.tags,
  templates: snapshot.templates,
  categoryBudgets: snapshot.categoryBudgets,
  planBooks: snapshot.planBooks ?? null,
  monthlyBudget: snapshot.monthlyBudget,
  defaultCurrency: snapshot.defaultCurrency,
  defaultSavingsPct: snapshot.defaultSavingsPct,
  dailyReminderHour: snapshot.dailyReminderHour,
  notificationPreferences: snapshot.notificationPreferences,
  loadedOptionalDomains:
    snapshot.loadedOptionalDomains ?? legacyOptionalDomains(snapshot),
});

const legacyOptionalDomains = (snapshot: DataSnapshot): string[] => {
  if (snapshot.secondaryLoaded) {
    return ['templates', 'notifications'];
  } else {
    return [];
  }
};

// The locally cached snapshot is the fields FIELD_GROUPS marks `rows` or
// `values`, plus a flag describing how far the fetch had got. The `status`
// fields describe the fetch rather than the data and are not stored.
export const toSnapshot = (state: DataState): DataSnapshot => {
  return {
    ...pickPersistedFields(state),
    secondaryLoaded: state.isSecondaryLoaded,
  };
};

const pickPersistedFields = (
  state: DataState,
): Pick<DataState, PersistedKey> => ({
  categories: state.categories,
  expenses: state.expenses,
  incomes: state.incomes,
  recurringExpenses: state.recurringExpenses,
  recurringIncomes: state.recurringIncomes,
  tags: state.tags,
  templates: state.templates,
  categoryBudgets: state.categoryBudgets,
  planBooks: state.planBooks,
  monthlyBudget: state.monthlyBudget,
  defaultCurrency: state.defaultCurrency,
  defaultSavingsPct: state.defaultSavingsPct,
  dailyReminderHour: state.dailyReminderHour,
  notificationPreferences: state.notificationPreferences,
  loadedOptionalDomains: state.loadedOptionalDomains,
});

// Builds the per-field setter surface over a dispatch. Written out rather than
// generated from the state keys: a loop would be a third of the lines, but
// `setExpenses` would then have no definition to jump to, and the type below
// already makes it impossible for a field to be added without its setter.
//
// dispatch is stable for the lifetime of the reducer, so the result of this
// only needs building once.
export const createSetters = (
  dispatch: (action: DataAction) => void,
): DataSetters => ({
  setLoadedOptionalDomains: (value) =>
    dispatch({ type: 'set', key: 'loadedOptionalDomains', value }),
  setCategories: (value) => dispatch({ type: 'set', key: 'categories', value }),
  setExpenses: (value) => dispatch({ type: 'set', key: 'expenses', value }),
  setIncomes: (value) => dispatch({ type: 'set', key: 'incomes', value }),
  setRecurringExpenses: (value) =>
    dispatch({ type: 'set', key: 'recurringExpenses', value }),
  setRecurringIncomes: (value) =>
    dispatch({ type: 'set', key: 'recurringIncomes', value }),
  setTags: (value) => dispatch({ type: 'set', key: 'tags', value }),
  setTemplates: (value) => dispatch({ type: 'set', key: 'templates', value }),
  setCategoryBudgets: (value) =>
    dispatch({ type: 'set', key: 'categoryBudgets', value }),
  setPlanBooks: (value) => dispatch({ type: 'set', key: 'planBooks', value }),
  setMonthlyBudget: (value) =>
    dispatch({ type: 'set', key: 'monthlyBudget', value }),
  setDefaultCurrency: (value) =>
    dispatch({ type: 'set', key: 'defaultCurrency', value }),
  setDefaultSavingsPct: (value) =>
    dispatch({ type: 'set', key: 'defaultSavingsPct', value }),
  setDailyReminderHour: (value) =>
    dispatch({ type: 'set', key: 'dailyReminderHour', value }),
  setNotificationPreferences: (value) =>
    dispatch({ type: 'set', key: 'notificationPreferences', value }),
  setIsInitialized: (value) =>
    dispatch({ type: 'set', key: 'isInitialized', value }),
  setIsSecondaryLoaded: (value) =>
    dispatch({ type: 'set', key: 'isSecondaryLoaded', value }),
  setHistoryStatus: (value) =>
    dispatch({ type: 'set', key: 'historyStatus', value }),
  setHasBootLoadError: (value) =>
    dispatch({ type: 'set', key: 'hasBootLoadError', value }),
});
