import { captureException } from '@/config/sentry';
import { recurringSuggestionService } from '@/common/api/recurringSuggestionService';
import type { PlanBooks } from '@/types/BudgetPlan';
import type { Expense } from '@/types/Expense';

export const replaceById = <T extends { id: string }>(
  list: T[],
  id: string,
  replacement: T,
): T[] =>
  list.map((item) => {
    if (item.id === id) {
      return replacement;
    }

    return item;
  });

export const patchById = <T extends { id: string }>(
  list: T[],
  id: string,
  patch: Partial<T>,
): T[] =>
  list.map((item) => {
    if (item.id === id) {
      return { ...item, ...patch } as T;
    }

    return item;
  });

export const pickByEdit = <T>(
  id: string | undefined | null,
  whenEdit: T,
  whenNew: T,
): T => {
  if (id) {
    return whenEdit;
  }

  return whenNew;
};

// --- Optimistic shapes ---
//
// The three ways an optimistic list write can go, each returning its own undo.
// Each undo reverses only its own change, and does it inside an updater so it
// lands after whatever else has happened to the list since. Restoring a
// snapshot of the whole list would also roll back every other write that
// overlapped: delete two rows, have the first fail, and the second comes back.

type SetItems<T> = (updater: T[] | ((prev: T[]) => T[])) => void;

// Optimistic create: show the row now, drop it if the write fails.
export const prependOptimistic = <T extends { id: string }>(
  setItems: SetItems<T>,
  item: T,
): (() => void) => {
  setItems((prev) => [item, ...prev]);

  return () => setItems((prev) => prev.filter((i) => i.id !== item.id));
};

// Optimistic delete: remove now; if the write fails, put that one row back
// where it was.
export const removeOptimistic = <T extends { id: string }>(
  setItems: SetItems<T>,
  id: string,
): (() => void) => {
  let removed: { item: T; index: number } | null = null;
  setItems((prev) => {
    const index = prev.findIndex((item) => item.id === id);
    if (index !== -1) {
      removed = { item: prev[index], index };
    }

    return prev.filter((i) => i.id !== id);
  });

  return () => setItems((prev) => restoreRemoved(prev, removed));
};

// The current values of the fields a patch is about to change.
export const pickFields = <T>(row: T, patch: Partial<T>): Partial<T> => {
  const fields: Partial<T> = {};
  for (const key of Object.keys(patch) as Array<keyof T>) {
    fields[key] = row[key];
  }

  return fields;
};

const restoreRemoved = <T extends { id: string }>(
  list: T[],
  removed: { item: T; index: number } | null,
): T[] => {
  if (!removed || list.some((item) => item.id === removed.item.id)) {
    return list;
  }

  const index = Math.min(removed.index, list.length);

  return [...list.slice(0, index), removed.item, ...list.slice(index)];
};

// Optimistic scalar setting (a currency, a reminder hour, a percentage):
// show the new value now, put the old one back if the write fails.
export const setScalarOptimistic = <T>(
  setValue: (value: T) => void,
  previous: T,
  next: T,
): (() => void) => {
  setValue(next);

  return () => setValue(previous);
};

// Links imported rows to the recurring schedules they belong to. It runs after
// the rows are saved, so a failure here must not report the import as failed:
// the user would retry, and the retry would insert every row a second time.
// Unlinked rows are still correct rows.
export const reconcileImportedRows = async (
  ownerId: string,
  imported: Expense[],
  refresh: () => Promise<void>,
): Promise<void> => {
  try {
    const linkedCount = await recurringSuggestionService.linkImported(
      ownerId,
      imported.map((row) => row.id),
    );
    if (0 < linkedCount) {
      await refresh();
    }
  } catch (error) {
    captureException(error, { tags: { operation: 'reconcileImport' } });
  }
};

// Without a plan there is nothing to change, the write that raced a sign-out
// is dropped.
export const updateBooksOrNull = (
  books: PlanBooks | null,
  update: (present: PlanBooks) => PlanBooks,
): PlanBooks | null => {
  if (null === books) {
    return null;
  } else {
    return update(books);
  }
};

type AllocationLinks = { allocationId: string | null; ids: string[] };

type LinkedRow = { id: string; allocation_id?: string | null };

// Moves bills or categories to other allocations, as two updaters. The undo
// gives a row back the allocation it had, unless something newer moved it.
export const createLinkChange = (links: AllocationLinks[]) => {
  const targets = new Map<string, string | null>();
  links.forEach((link) =>
    link.ids.forEach((id) => targets.set(id, link.allocationId)),
  );
  const previous = new Map<string, string | null>();

  return {
    apply: <T extends LinkedRow>(rows: T[]): T[] =>
      rows.map((row) => {
        if (targets.has(row.id)) {
          previous.set(row.id, row.allocation_id ?? null);

          return { ...row, allocation_id: targets.get(row.id) };
        } else {
          return row;
        }
      }),
    undo: <T extends LinkedRow>(rows: T[]): T[] =>
      rows.map((row) => {
        if (
          previous.has(row.id) &&
          targets.get(row.id) === (row.allocation_id ?? null)
        ) {
          return { ...row, allocation_id: previous.get(row.id) };
        } else {
          return row;
        }
      }),
  };
};
