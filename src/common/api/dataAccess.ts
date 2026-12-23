import { buildKeysetFilter } from '@/common/api/keysetPagination';
import type { Expense } from '@/types/Expense';

// Embeds select only the columns the UI renders (see EmbeddedCategory /
// EmbeddedTag): a full categories(*)/tags(*) embed roughly doubles every
// transaction row, which inflates history fetches and the localStorage
// snapshot for no benefit.
export const CATEGORY_EMBED =
  'category:categories(id, name, color, icon, type, kind)';
// Every tag embed names its FK explicitly. The bare `tags` embed name turned
// ambiguous for expenses when expense_tags landed (two relationships →
// PGRST201, HTTP 300) and broke months-stale PWA bundles that still sent it;
// 20260731165831_restore_legacy_tags_embed.sql shims those legacy clients
// with a computed relationship. Naming the FK keeps today's bundles immune
// if a second relationship path to tags ever appears on these tables.
export const EXPENSE_TAG_EMBED =
  'tag:tags!expenses_tag_id_fkey(id, name, color)';
export const SELECT_WITH_CATEGORY_AND_TAG = `*, ${CATEGORY_EMBED}, ${EXPENSE_TAG_EMBED}`;
export const SELECT_WITH_CATEGORY = `*, ${CATEGORY_EMBED}`;

export type ExpenseWritePayload = Partial<Expense>;

// Payloads queued by an earlier release can still carry these two keys, and
// PostgREST refuses a column it does not know.
export const withoutRetiredFields = (
  payload: ExpenseWritePayload,
): ExpenseWritePayload => {
  const {
    extra_tag_ids: _tagIds,
    extra_tags: _tags,
    ...fields
  } = payload as ExpenseWritePayload & Record<string, unknown>;

  return fields as ExpenseWritePayload;
};

// PostgREST silently caps every request at 1000 rows, so any fetch that can
// grow past that (transaction history) must
// page until a short page arrives — otherwise older rows just vanish.
export const SUPABASE_PAGE_SIZE = 1000;

export const transactionCursorFilter = (cursor: Expense): string => {
  return buildKeysetFilter(
    [
      { name: 'date', value: cursor.date },
      { name: 'created_at', value: cursor.created_at },
      { name: 'id', value: cursor.id },
    ],
    'descending',
  );
};

export const buildBulkExpense = <T extends Record<string, unknown>>(
  expense: T,
  ownerId: string,
): T & Record<string, unknown> => ({ ...expense, user_id: ownerId });

export type PageResult = {
  data: unknown;
  error: { message: string } | null;
};

export const fetchAllPages = async <T>(
  buildPage: (cursor: T | null) => PromiseLike<PageResult>,
): Promise<T[]> => {
  const rows: T[] = [];
  let cursor: T | null = null;

  // Each page starts after the last fully ordered row from the previous page.
  // Unlike OFFSET, the cost stays flat for deep histories and concurrent
  // inserts cannot shift rows across a page boundary.
  for (;;) {
    const { data, error } = await buildPage(cursor);
    if (error) {
      throw error;
    }

    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < SUPABASE_PAGE_SIZE) {
      break;
    }
    cursor = page[page.length - 1];
  }

  return rows;
};
