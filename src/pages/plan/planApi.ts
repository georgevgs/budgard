import { supabase } from '@/config/supabase';
import { done, maybeRow, row, rows } from '@/common/api/supabaseCrud';
import type {
  AllocationDraft,
  BudgetPlan,
  FundingDraft,
  NewAllocation,
  PaymentSource,
  PlanAllocation,
  PlanBooks,
  PlanFunding,
  PlanSnapshot,
  SnapshotDraft,
} from '@/types/BudgetPlan';

// Supabase queries for the full plan. The simple budget stays in budgetApi.
export const planApi = {
  // Without a plan there is nothing else to read, so the simple budget pays
  // for one small query and no more.
  async getPlanBooksOrNull(
    ownerId: string,
    signal: AbortSignal = new AbortController().signal,
  ): Promise<PlanBooks | null> {
    const plan = await maybeRow<BudgetPlan>(
      supabase
        .from('budget_plans')
        .select('*')
        .eq('user_id', ownerId)
        .abortSignal(signal)
        .maybeSingle(),
    );
    if (null === plan) {
      return null;
    }

    const read = <T>(table: string, order: string) =>
      rows<T>(
        supabase
          .from(table)
          .select('*')
          .eq('user_id', ownerId)
          .order(order)
          .abortSignal(signal),
      );
    const [sources, allocations, fundings, snapshots] = await Promise.all([
      read<PaymentSource>('payment_sources', 'name'),
      read<PlanAllocation>('plan_allocations', 'position'),
      read<PlanFunding>('plan_fundings', 'month'),
      read<PlanSnapshot>('plan_snapshots', 'month'),
    ]);

    return { plan, sources, allocations, fundings, snapshots };
  },

  // Client ids and upserts, so a retry after a partial start adds nothing twice.
  async createPlan(currency: string, ownerId: string) {
    return row<BudgetPlan>(
      supabase
        .from('budget_plans')
        .upsert(
          { user_id: ownerId, currency, is_enabled: true },
          { onConflict: 'user_id' },
        )
        .select()
        .single(),
    );
  },

  async updatePlan(
    patch: Partial<Pick<BudgetPlan, 'is_enabled' | 'allowance_period'>>,
    ownerId: string,
  ) {
    return row<BudgetPlan>(
      supabase
        .from('budget_plans')
        .update(patch)
        .eq('user_id', ownerId)
        .select()
        .single(),
    );
  },

  async createPaymentSource(name: string, ownerId: string) {
    return row<PaymentSource>(
      supabase
        .from('payment_sources')
        .insert({ user_id: ownerId, name })
        .select()
        .single(),
    );
  },

  async createAllocations(drafts: NewAllocation[], ownerId: string) {
    return rows<PlanAllocation>(
      supabase
        .from('plan_allocations')
        .upsert(drafts.map((draft) => ({ ...draft, user_id: ownerId })))
        .select(),
    );
  },

  async updateAllocation(
    patch: Partial<AllocationDraft>,
    allocationId: string,
    ownerId: string,
  ) {
    return row<PlanAllocation>(
      supabase
        .from('plan_allocations')
        .update(patch)
        .eq('user_id', ownerId)
        .eq('id', allocationId)
        .select()
        .single(),
    );
  },

  async linkToAllocation(
    table: 'categories' | 'recurring_expenses',
    ids: string[],
    allocationId: string | null,
    ownerId: string,
  ) {
    if (0 < ids.length) {
      await done(
        supabase
          .from(table)
          .update({ allocation_id: allocationId })
          .eq('user_id', ownerId)
          .in('id', ids),
      );
    }
  },

  async upsertFundings(drafts: FundingDraft[], ownerId: string) {
    return rows<PlanFunding>(
      supabase
        .from('plan_fundings')
        .upsert(
          drafts.map((draft) => ({ ...draft, user_id: ownerId })),
          { onConflict: 'allocation_id,month' },
        )
        .select(),
    );
  },

  async deleteFunding(allocationId: string, month: string, ownerId: string) {
    await done(
      supabase
        .from('plan_fundings')
        .delete()
        .eq('user_id', ownerId)
        .eq('allocation_id', allocationId)
        .eq('month', month),
    );
  },

  async upsertSnapshots(drafts: SnapshotDraft[], ownerId: string) {
    return rows<PlanSnapshot>(
      supabase
        .from('plan_snapshots')
        .upsert(
          drafts.map((draft) => ({ ...draft, user_id: ownerId })),
          { onConflict: 'user_id,month' },
        )
        .select(),
    );
  },
};
