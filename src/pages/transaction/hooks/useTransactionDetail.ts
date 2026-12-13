import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { subMonths } from 'date-fns';
import {
  useExpensesData,
  useIncomesData,
  useDataConfig,
} from '@/common/contexts/DataContext';
import { useExpenseOps } from '@/common/hooks/dataOps/useExpenseOps';
import { useIncomeOps } from '@/common/hooks/dataOps/useIncomeOps';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { toIsoDate } from '@/constants/dates';
import { sumAmounts } from '@/constants/money';
import { countsAsSpending } from '@/constants/spending';
import type { Expense } from '@/types/Expense';

const SIMILAR_LIMIT = 4;
const HISTORY_MONTHS = 12;

export type UseTransactionDetailReturn = {
  transaction: Expense | undefined;
  isIncome: boolean;
  currency: string;
  // Everything else with the same description, most recent first — the answer
  // to "how often do I do this", which a single row cannot give.
  similar: Expense[];
  // What this description has cost across the transaction's own month.
  monthTotal: number;
  monthCount: number;
  // The same description over the last 12 months, counted from today.
  yearTotal: number;
  yearCount: number;
  note: string;
  isNoteDirty: boolean;
  isExcluded: boolean;
  setNote: (value: string) => void;
  saveNote: () => Promise<void>;
  toggleExcluded: () => Promise<void>;
  remove: () => Promise<void>;
};

// Everything the detail screen needs about one transaction, including the
// context that makes it worth opening: how often this repeats and what it
// adds up to. A row on its own is just the amount you already saw in the list.
export const useTransactionDetail = (
  id: string,
): UseTransactionDetailReturn => {
  const expenses = useExpensesData();
  const incomes = useIncomesData();
  const { defaultCurrency } = useDataConfig();
  const { handleExpenseSubmit, handleExpenseDelete } = useExpenseOps();
  const { handleIncomeSubmit, handleIncomeDelete } = useIncomeOps();
  const navigate = useNavigate();
  const now = useCurrentDate();

  const transaction = useMemo(
    () => [...expenses, ...incomes].find((row) => row.id === id),
    [expenses, incomes, id],
  );

  const [noteDraft, setNoteDraft] = useState<string | null>(null);

  const stats = useMemo(
    () => buildStats(transaction, expenses, incomes, now),
    [transaction, expenses, incomes, now],
  );

  const savedNote = transaction?.note ?? '';
  const note = noteDraft ?? savedNote;

  const submitPatch = async (
    row: Expense,
    patch: Partial<Expense>,
  ): Promise<void> => {
    if ('income' === row.type) {
      await handleIncomeSubmit(patch, row.id);
    } else {
      await handleExpenseSubmit(patch, row.id);
    }
  };

  const deleteRow = async (row: Expense): Promise<void> => {
    if ('income' === row.type) {
      await handleIncomeDelete(row.id);
    } else {
      await handleExpenseDelete(row.id);
    }
  };

  const saveNote = async () => {
    if (!transaction || note === savedNote) {
      return;
    }
    await submitPatch(transaction, { note: noteOrNull(note) });
    setNoteDraft(null);
  };

  const toggleExcluded = async () => {
    if (!transaction) {
      return;
    }
    await submitPatch(transaction, {
      is_excluded: true !== transaction.is_excluded,
    });
  };

  const remove = async () => {
    if (!transaction) {
      return;
    }
    // Leave before the row disappears from under the screen, or the detail
    // view renders its own not-found state for a frame on the way out.
    navigate(-1);
    await deleteRow(transaction);
  };

  return {
    transaction,
    isIncome: transaction?.type === 'income',
    currency: defaultCurrency,
    similar: stats.similar,
    monthTotal: stats.monthTotal,
    monthCount: stats.monthCount,
    yearTotal: stats.yearTotal,
    yearCount: stats.yearCount,
    note,
    isNoteDirty: note !== savedNote,
    isExcluded: Boolean(transaction?.is_excluded),
    setNote: setNoteDraft,
    saveNote,
    toggleExcluded,
    remove,
  };
};

const NO_STATS = {
  similar: [] as Expense[],
  monthTotal: 0,
  monthCount: 0,
  yearTotal: 0,
  yearCount: 0,
};

const buildStats = (
  transaction: Expense | undefined,
  expenses: Expense[],
  incomes: Expense[],
  now: Date,
) => {
  if (undefined === transaction) {
    return NO_STATS;
  }

  let pool = expenses;
  if (transaction.type === 'income') {
    pool = incomes;
  }
  const label = normalise(transaction.description);
  const monthKey = transaction.date.slice(0, 7);

  const matches = pool.filter(
    (row) => row.id !== transaction.id && normalise(row.description) === label,
  );

  const thisMonth = pool.filter(
    (row) =>
      normalise(row.description) === label && row.date.slice(0, 7) === monthKey,
  );

  const yearStart = toIsoDate(subMonths(now, HISTORY_MONTHS));
  const yearEnd = toIsoDate(now);
  const lastYear = pool.filter(
    (row) =>
      normalise(row.description) === label &&
      row.date >= yearStart &&
      row.date <= yearEnd,
  );

  return {
    similar: [...matches]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, SIMILAR_LIMIT),
    monthTotal: sumRows(transaction, thisMonth),
    monthCount: thisMonth.length,
    yearTotal: sumRows(transaction, lastYear),
    yearCount: lastYear.length,
  };
};

// An excluded row is still one of the rows counted, but it is not part of the
// total.
const sumRows = (transaction: Expense, rows: Expense[]): number =>
  sumAmounts(
    rows
      .filter((row) => 'income' === transaction.type || countsAsSpending(row))
      .map((row) => row.amount),
  );

// "Tesco" and "tesco " are the same shop. Nothing cleverer than this until
// there is a real merchant field to match on.
const normalise = (description: string): string =>
  description.trim().toLowerCase();

const noteOrNull = (note: string): string | null => {
  const trimmed = note.trim();
  if ('' === trimmed) {
    return null;
  } else {
    return trimmed;
  }
};
