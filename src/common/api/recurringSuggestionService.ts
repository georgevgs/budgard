import { supabase } from '@/config/supabase';
import { row, rows } from '@/common/api/supabaseCrud';

type Dismissal = {
  user_id: string;
  fingerprint: string;
  created_at: string;
};

export const recurringSuggestionService = {
  async getDismissals(ownerId: string, signal?: AbortSignal) {
    let query = supabase
      .from('recurring_suggestion_dismissals')
      .select('*')
      .eq('user_id', ownerId);
    if (signal) {
      query = query.abortSignal(signal);
    }

    return rows<Dismissal>(query);
  },

  async dismiss(fingerprint: string, ownerId: string) {
    return row<Dismissal>(
      supabase
        .from('recurring_suggestion_dismissals')
        .upsert(
          { user_id: ownerId, fingerprint },
          { onConflict: 'user_id,fingerprint' },
        )
        .select()
        .single(),
    );
  },

  async linkImported(ownerId: string, expenseIds: string[]) {
    return row<number>(
      supabase.rpc('link_imported_recurring', {
        p_owner_id: ownerId,
        p_expense_ids: expenseIds,
      }),
    );
  },
};
