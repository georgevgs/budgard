import { supabase } from '@/config/supabase';
import { done, isDuplicateOf } from '@/common/api/supabaseCrud';
import {
  SELECT_WITH_CATEGORY_AND_TAG,
  SUPABASE_PAGE_SIZE,
  buildBulkExpense,
  fetchAllPages,
  transactionCursorFilter,
  withoutRetiredFields,
} from '@/common/api/dataAccess';
import type { ExpenseWritePayload } from '@/common/api/dataAccess';
import type { Expense } from '@/types/Expense';

// Supabase queries for expenses, at the feature root so an audit of what
// this feature reads and writes is one file.
export const expensesApi = {
  async getExpenses(
    ownerId: string,
    signal?: AbortSignal,
    sinceDate?: string,
    beforeDate?: string,
  ) {
    return fetchAllPages<Expense>((cursor) => {
      let query = supabase
        .from('expenses')
        .select(SELECT_WITH_CATEGORY_AND_TAG)
        .eq('user_id', ownerId)
        .eq('type', 'expense')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(SUPABASE_PAGE_SIZE);
      if (sinceDate) {
        query = query.gte('date', sinceDate);
      }
      if (beforeDate) {
        query = query.lt('date', beforeDate);
      }
      if (cursor) {
        query = query.or(transactionCursorFilter(cursor));
      }
      if (signal) {
        query = query.abortSignal(signal);
      }

      return query;
    });
  },

  async updateExpense(expenseData: ExpenseWritePayload, expenseId: string) {
    // Strip immutable fields — user_id, id, created_at must never be changed via update.
    // RLS WITH CHECK also enforces this server-side, but stripping client-side is defence-in-depth.
    const {
      user_id: _u,
      id: _i,
      created_at: _c,
      ...safeUpdate
    } = withoutRetiredFields(expenseData);
    const { data, error } = await supabase
      .from('expenses')
      .update(safeUpdate)
      .eq('id', expenseId)
      .select(SELECT_WITH_CATEGORY_AND_TAG)
      .single();

    if (error) {
      throw error;
    }

    return data as Expense;
  },

  // Idempotent when the payload carries its own id: a create that already
  // landed — the request outlived the client timeout, or a queued write is
  // replayed, or the user tapped "Try again" — answers with the saved row
  // instead of inserting it a second time.
  async createExpense(expenseData: ExpenseWritePayload, ownerId: string) {
    const fields = withoutRetiredFields(expenseData);
    const { id } = fields;
    const { data, error } = await supabase
      .from('expenses')
      .insert({ ...fields, user_id: ownerId })
      .select(SELECT_WITH_CATEGORY_AND_TAG)
      .single();

    if (
      undefined !== id &&
      '' !== id &&
      isDuplicateOf(error, 'expenses_pkey')
    ) {
      return this.getExpenseById(id);
    } else if (null !== error) {
      throw error;
    } else {
      return data as Expense;
    }
  },

  async getExpenseById(expenseId: string) {
    const { data, error } = await supabase
      .from('expenses')
      .select(SELECT_WITH_CATEGORY_AND_TAG)
      .eq('id', expenseId)
      .single();

    if (error) {
      throw error;
    }

    return data as Expense;
  },

  async createExpensesBulk(
    expensesData: Array<{
      date: string;
      description: string;
      amount: number;
      category_id: string | null;
      // Carried by splits so the parts inherit what the original was: its
      // primary tag, its note, and whether it counted towards totals.
      tag_id?: string | null;
      note?: string | null;
      is_excluded?: boolean;
    }>,
    ownerId: string,
  ) {
    const { data, error } = await supabase
      .from('expenses')
      .insert(expensesData.map((expense) => buildBulkExpense(expense, ownerId)))
      .select(SELECT_WITH_CATEGORY_AND_TAG);

    if (error) {
      throw error;
    }

    return data as Expense[];
  },

  async deleteExpense(expenseId: string) {
    await done(supabase.from('expenses').delete().eq('id', expenseId));
  },
};
