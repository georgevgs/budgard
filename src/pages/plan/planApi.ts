import { supabase } from '@/config/supabase';
import { done, maybeRow, row, rows } from '@/common/api/supabaseCrud';
import type {
  AllocationDraft,
  BudgetPlan,
  FundingDraft,
  NewAllocation,
  NewPaymentSource,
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
  // for one small query and no more. A device that already knows of a plan
  // asks for everything at once and saves a round trip.
  async getPlanBooksOrNull(
    ownerId: string,
    signal: AbortSignal = new AbortController().signal,
    isPlanExpected = false,
  ): Promise<PlanBooks | null> {
    if (isPlanExpected) {
      const [plan, tables] = await Promise.all([
        readPlanOrNull(ownerId, signal),
        readPlanTables(ownerId, signal),
      ]);

      return toBooksOrNull(plan, tables);
    } else {
      const plan = await readPlanOrNull(ownerId, signal);
      if (null === plan) {
        return null;
      } else {
        return { plan, ...(await readPlanTables(ownerId, signal)) };
      }
    }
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

  async createPaymentSource(source: NewPaymentSource, ownerId: string) {
    return row<PaymentSource>(
      supabase
        .from('payment_sources')
        .upsert({ ...source, user_id: ownerId })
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

  async deleteFundings(
    allocationIds: string[],
    month: string,
    ownerId: string,
  ) {
    await done(
      supabase
        .from('plan_fundings')
        .delete()
        .eq('user_id', ownerId)
        .in('allocation_id', allocationIds)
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

const readPlanOrNull = (
  ownerId: string,
  signal: AbortSignal,
): Promise<BudgetPlan | null> =>
  maybeRow<BudgetPlan>(
    supabase
      .from('budget_plans')
      .select('*')
      .eq('user_id', ownerId)
      .abortSignal(signal)
      .maybeSingle(),
  );

type PlanTables = Omit<PlanBooks, 'plan'>;

const readPlanTables = async (
  ownerId: string,
  signal: AbortSignal,
): Promise<PlanTables> => {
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

  return { sources, allocations, fundings, snapshots };
};

const toBooksOrNull = (
  plan: BudgetPlan | null,
  tables: PlanTables,
): PlanBooks | null => {
  if (null === plan) {
    return null;
  } else {
    return { plan, ...tables };
  }
};
