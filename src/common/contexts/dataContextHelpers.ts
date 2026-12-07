export const mergeUniqueById = <T extends { id: string }>(
  prev: T[],
  incoming: T[],
): T[] => {
  const existingIds = new Set(prev.map((item) => item.id));
  const fresh = incoming.filter((item) => !existingIds.has(item.id));

  if (fresh.length === 0) {
    return prev;
  }

  return [...prev, ...fresh];
};

// Replaces the recent-window slice of state with fresh server rows while
// keeping the pre-cutoff tail that stage 2 already loaded. A plain replace
// would wipe that tail on every foreground refetch; a plain merge would
// resurrect rows deleted on another device. The id guard covers a row whose
// date was edited across the cutoff on another device — it must not appear
// in both halves.
export const replaceRecentWindow = <T extends { id: string; date: string }>(
  prev: T[],
  recent: T[],
  cutoff: string,
): T[] => {
  const recentIds = new Set(recent.map((row) => row.id));
  const olderTail = prev.filter(
    (row) => row.date < cutoff && !recentIds.has(row.id),
  );

  return [...recent, ...olderTail];
};

// Lays the writes still waiting in the offline queue back over rows the server
// just returned. A queued create or edit keeps the local row (the server has
// not seen it, or has an older version); a queued delete stays deleted. See
// PendingWrites for what went wrong without this.
export const keepPendingWrites = <T extends { id: string }>(
  local: T[],
  fresh: T[],
  pending: { kept: ReadonlySet<string>; deleted: ReadonlySet<string> },
): T[] => {
  if (pending.kept.size === 0 && pending.deleted.size === 0) {
    return fresh;
  }

  const localById = new Map(local.map((row) => [row.id, row]));
  const freshIds = new Set(fresh.map((row) => row.id));
  const merged = fresh
    .filter((row) => !pending.deleted.has(row.id))
    .map((row) => {
      if (!pending.kept.has(row.id)) {
        return row;
      }

      return localById.get(row.id) ?? row;
    });
  const unsynced = local.filter(
    (row) => pending.kept.has(row.id) && !freshIds.has(row.id),
  );

  return [...unsynced, ...merged];
};

// Keeps the previous object for every row the server returned unchanged, and
// the previous array when nothing moved, so an idle refetch re-renders nothing.
export const reuseUnchangedRows = <T extends { id: string }>(
  previous: T[],
  next: T[],
): T[] => {
  const previousById = new Map(previous.map((row) => [row.id, row]));
  const rows = next.map((row) =>
    pickUnchangedRow(previousById.get(row.id), row),
  );
  if (isSameList(previous, rows)) {
    return previous;
  } else {
    return rows;
  }
};

const pickUnchangedRow = <T>(previousRow: T | undefined, row: T): T => {
  if (undefined !== previousRow && isSameRow(previousRow, row)) {
    return previousRow;
  } else {
    return row;
  }
};

const isSameRow = <T>(first: T, second: T): boolean => {
  return first === second || JSON.stringify(first) === JSON.stringify(second);
};

const isSameList = <T>(first: T[], second: T[]): boolean => {
  return (
    first.length === second.length &&
    first.every((row, index) => row === second[index])
  );
};

export const isAbortError = (error: unknown): boolean => {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  if (error instanceof Error && error.message.includes('AbortError')) {
    return true;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    String((error as Record<string, unknown>).message).includes('AbortError')
  ) {
    return true;
  }

  return false;
};

// Supabase/PostgREST returns these when the JWT has lapsed (common on iOS PWA
// after backgrounding). supabase-js refreshes the session and the next call
// succeeds, so there's nothing actionable to report.
export const isExpiredJwtError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const record = error as Record<string, unknown>;
  if (record.code === 'PGRST301' || record.code === 'PGRST303') {
    return true;
  }
  if (
    typeof record.message === 'string' &&
    record.message.toLowerCase().includes('jwt expired')
  ) {
    return true;
  }

  return false;
};
