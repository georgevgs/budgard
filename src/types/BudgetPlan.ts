export type AllowancePeriod = 'weekly' | 'monthly';

export type AllocationKind =
  'fixed' | 'flexible' | 'reserve' | 'investment' | 'goal';

// Amounts ending in _minor are whole minor units of `BudgetPlan.currency`.
export type BudgetPlan = {
  id: string;
  user_id: string;
  is_enabled: boolean;
  allowance_period: AllowancePeriod;
  currency: string;
  created_at: string;
  updated_at: string;
};

export type PaymentSource = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
};

export type NewPaymentSource = Pick<PaymentSource, 'id' | 'name'>;

export type PlanAllocation = {
  id: string;
  user_id: string;
  name: string;
  icon: string | null;
  kind: AllocationKind;
  cadence: AllowancePeriod;
  amount_minor: number;
  payment_source_id: string | null;
  opening_minor: number;
  starts_on: string;
  target_minor: number | null;
  target_date: string | null;
  position: number;
  is_archived: boolean;
  created_at: string;
};

export type PlanFunding = {
  id: string;
  user_id: string;
  allocation_id: string;
  // The first day of the month, yyyy-MM-dd.
  month: string;
  amount_minor: number;
};

// Everything the full plan stores, null for the simple budget.
export type PlanBooks = {
  plan: BudgetPlan;
  sources: PaymentSource[];
  allocations: PlanAllocation[];
  fundings: PlanFunding[];
  snapshots: PlanSnapshot[];
};

export type SnapshotAllocation = {
  id: string;
  name: string;
  icon: string | null;
  kind: AllocationKind;
  planned: number;
};

export type PlanSnapshot = {
  id: string;
  user_id: string;
  month: string;
  planned: { income: number; allocations: SnapshotAllocation[] };
  // Keyed by allocation id.
  actual: {
    income: number;
    unassigned: number;
    allocations: Record<
      string,
      { spent: number; funded: number; balance: number }
    >;
  };
};

export type AllocationDraft = Omit<
  PlanAllocation,
  'id' | 'user_id' | 'created_at'
>;

export type NewAllocation = AllocationDraft & { id: string };

export type FundingDraft = Pick<
  PlanFunding,
  'allocation_id' | 'month' | 'amount_minor'
>;

export type SnapshotDraft = Pick<PlanSnapshot, 'month' | 'planned' | 'actual'>;
