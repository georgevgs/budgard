import { useMemo, useState } from 'react';
import { format, startOfQuarter, startOfYear, subDays } from 'date-fns';
import { useIncomesData } from '@/common/contexts/DataContext';
import { expenseHasTag } from '@/constants/expenseTags';
import { UNCATEGORIZED_VALUE } from '@/pages/activity/utils/expenseFilters';
import type { Expense } from '@/types/Expense';

export type ActivityKind = 'all' | 'expense' | 'income';

export type FilterMode = 'include' | 'exclude';

// One time control, not two. A month stepper sitting next to a separate
// "last 30 days" preset gives the user two overlapping answers to "when",
// so the presets live in the same select as the month and win outright —
// the stepper is only offered while the period is 'month'.
export type ActivityPeriod =
  'month' | 'last7' | 'last30' | 'last90' | 'thisQuarter' | 'thisYear' | 'all';

export const useActivityFeed = (
  expenses: Expense[],
  now: Date = new Date(),
) => {
  const incomes = useIncomesData();
  const [selectedMonth, setSelectedMonth] = useState(
    format(new Date(), 'yyyy-MM'),
  );
  const [period, setPeriod] = useState<ActivityPeriod>('month');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<ActivityKind>('all');
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );
  const [categoryFilterMode, setCategoryFilterMode] =
    useState<FilterMode>('include');
  const [tagFilterMode, setTagFilterMode] = useState<FilterMode>('include');

  // Merging the two collections clones every row and sorts the result, and
  // that answer only changes when the rows do. Keeping it out of the filter
  // memo below means a keystroke re-runs the filters over an already-sorted
  // array instead of rebuilding it — the cost of typing stops growing with
  // the length of the history.
  const allRows = useMemo(
    () =>
      [
        ...expenses.map((row) => normalizeType(row, 'expense')),
        ...incomes.map((row) => normalizeType(row, 'income')),
      ].sort(compareNewestFirst),
    [expenses, incomes],
  );

  const activity = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const isSearchingAllTime = normalizedSearch.length > 0;
    const effectivePeriod = resolveEffectivePeriod(period, isSearchingAllTime);
    const periodRows = allRows.filter((row) =>
      isInPeriod(row, effectivePeriod, selectedMonth, now),
    );
    const matches = (row: Expense) =>
      matchesKind(row, kind) &&
      matchesTag(row, selectedTagId, tagFilterMode) &&
      matchesCategory(row, selectedCategoryId, categoryFilterMode) &&
      matchesSearch(row, normalizedSearch);
    const filteredRows = periodRows.filter(matches);

    return {
      periodRows,
      filteredRows,
      effectivePeriod,
      isSearchingAllTime,
      expenseTotal: sumKind(filteredRows, 'expense'),
      incomeTotal: sumKind(filteredRows, 'income'),
    };
  }, [
    allRows,
    categoryFilterMode,
    kind,
    now,
    period,
    search,
    selectedCategoryId,
    selectedMonth,
    selectedTagId,
    tagFilterMode,
  ]);

  const showAllActivity = () => {
    setPeriod('all');
    setSearch('');
    setKind('all');
    setSelectedCategoryId(null);
    setSelectedTagId(null);
    setCategoryFilterMode('include');
    setTagFilterMode('include');
  };

  return {
    ...activity,
    hasTransactions: allRows.length > 0,
    // The period control always holds a value, so it isn't a "filter" — only
    // the controls that can hide rows from within the chosen period count.
    hasActiveFilters:
      search.trim().length > 0 ||
      kind !== 'all' ||
      selectedTagId !== null ||
      selectedCategoryId !== null,
    selectedMonth,
    setSelectedMonth,
    period,
    setPeriod,
    // Names the CSV after what it actually contains, so two exports taken
    // under different periods don't collide in the downloads folder.
    exportScope: resolveExportScope(activity.effectivePeriod, selectedMonth),
    search,
    setSearch,
    kind,
    setKind,
    selectedTagId,
    setSelectedTagId,
    selectedCategoryId,
    setSelectedCategoryId,
    categoryFilterMode,
    setCategoryFilterMode,
    tagFilterMode,
    setTagFilterMode,
    showAllActivity,
  };
};

const resolveExportScope = (
  period: ActivityPeriod,
  selectedMonth: string,
): string => {
  if (period === 'month') {
    return selectedMonth;
  }

  return period;
};

// The earliest date a period includes, as YYYY-MM-DD. Null means unbounded,
// which is what 'all' and 'month' use — 'month' matches on a prefix instead.
const getPeriodStart = (period: ActivityPeriod, now: Date): string | null => {
  if (period === 'last7') {
    return format(subDays(now, 6), 'yyyy-MM-dd');
  }
  if (period === 'last30') {
    return format(subDays(now, 29), 'yyyy-MM-dd');
  }
  if (period === 'last90') {
    return format(subDays(now, 89), 'yyyy-MM-dd');
  }
  if (period === 'thisQuarter') {
    return format(startOfQuarter(now), 'yyyy-MM-dd');
  }
  if (period === 'thisYear') {
    return format(startOfYear(now), 'yyyy-MM-dd');
  }

  return null;
};

const isInPeriod = (
  row: Expense,
  period: ActivityPeriod,
  selectedMonth: string,
  now: Date,
): boolean => {
  if (period === 'all') {
    return true;
  }
  if (period === 'month') {
    return row.date.slice(0, 7) === selectedMonth;
  }

  const start = getPeriodStart(period, now);
  if (!start) {
    return true;
  }

  // Dates are YYYY-MM-DD, so a string compare is an ordering compare.
  return row.date >= start;
};

const resolveEffectivePeriod = (
  period: ActivityPeriod,
  isSearchingAllTime: boolean,
): ActivityPeriod => {
  if (isSearchingAllTime) {
    return 'all';
  }

  return period;
};

const matchesKind = (row: Expense, kind: ActivityKind): boolean => {
  if (kind === 'all') {
    return true;
  }

  return row.type === kind;
};

const matchesTag = (
  row: Expense,
  selectedTagId: string | null,
  mode: FilterMode,
): boolean => {
  if (null === selectedTagId || '' === selectedTagId) {
    return true;
  }

  return applyMode(expenseHasTag(row, selectedTagId), mode);
};

const matchesCategory = (
  row: Expense,
  selectedCategoryId: string | null,
  mode: FilterMode,
): boolean => {
  if (null === selectedCategoryId || '' === selectedCategoryId) {
    return true;
  }

  return applyMode(isInCategory(row, selectedCategoryId), mode);
};

const isInCategory = (row: Expense, categoryId: string): boolean => {
  if (UNCATEGORIZED_VALUE === categoryId) {
    return (
      null === row.category_id ||
      undefined === row.category_id ||
      '' === row.category_id
    );
  } else {
    return row.category_id === categoryId;
  }
};

// Leave out keeps exactly the rows the picked value would have hidden.
const applyMode = (isPicked: boolean, mode: FilterMode): boolean => {
  if ('exclude' === mode) {
    return false === isPicked;
  } else {
    return isPicked;
  }
};

const matchesSearch = (row: Expense, search: string): boolean => {
  if (search.length === 0) {
    return true;
  }
  if (row.description.toLocaleLowerCase().includes(search)) {
    return true;
  }
  if (row.category?.name.toLocaleLowerCase().includes(search)) {
    return true;
  }
  if (row.note?.toLocaleLowerCase().includes(search)) {
    return true;
  }
  if (matchesAmount(row, search)) {
    return true;
  }

  return doesTagMatch(row, search);
};

// People remember money as a number long after they have forgotten what they
// called it — "about 45 euros, sometime in spring". Both separators are
// accepted because the app formats with a comma and keyboards offer a dot.
const matchesAmount = (row: Expense, search: string): boolean => {
  const query = search.replace(/[^\d.,]/g, '').replace(',', '.');
  if (query.length === 0) {
    return false;
  }

  const amount = Math.abs(row.amount);

  return (
    amount.toFixed(2).startsWith(query) ||
    String(Math.round(amount)) === query.replace(/\.$/, '')
  );
};

const normalizeType = (row: Expense, type: 'expense' | 'income'): Expense => ({
  ...row,
  type,
});

const compareNewestFirst = (a: Expense, b: Expense): number => {
  const dateComparison = b.date.localeCompare(a.date);
  if (dateComparison !== 0) {
    return dateComparison;
  }

  return b.created_at.localeCompare(a.created_at);
};

const doesTagMatch = (row: Expense, search: string): boolean => {
  if (row.tag?.name.toLocaleLowerCase().includes(search)) {
    return true;
  }
  if (!row.extra_tags) {
    return false;
  }

  return row.extra_tags.some((tag) =>
    tag.name.toLocaleLowerCase().includes(search),
  );
};

// The period summary is a total, so an excluded row is left out of it —
// even though the row itself stays in the feed below, because it happened.
const sumKind = (rows: Expense[], kind: 'expense' | 'income'): number =>
  rows.reduce((sum, row) => {
    if (row.type !== kind) {
      return sum;
    }
    if (row.is_excluded) {
      return sum;
    }

    return sum + row.amount;
  }, 0);
