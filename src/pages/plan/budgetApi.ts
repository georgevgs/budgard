import { supabase } from '@/config/supabase';
import { maybeRow, row } from '@/common/api/supabaseCrud';
import type { Budget } from '@/types/Budget';

// Supabase queries for budget, at the feature root so an audit of what
// this feature reads and writes is one file.
export const budgetApi = {
  async getBudget(ownerId: string, signal?: AbortSignal) {
    let query = supabase
      .from('user_budgets')
      .select(
        'id, user_id, monthly_amount, default_savings_pct, default_currency, created_at, updated_at',
      )
      .eq('user_id', ownerId);
    if (signal) {
      query = query.abortSignal(signal);
    }

    return maybeRow<Budget>(query.maybeSingle());
  },

  async upsertBudget(monthlyAmount: number, ownerId: string) {
    return row<Budget>(
      supabase
        .from('user_budgets')
        .upsert(
          { user_id: ownerId, monthly_amount: monthlyAmount },
          { onConflict: 'user_id' },
        )
        .select(
          'id, user_id, monthly_amount, default_savings_pct, default_currency, created_at, updated_at',
        )
        .maybeSingle(),
    );
  },
};
