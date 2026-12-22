import type { AllocationSave } from '@/common/hooks/dataOps/useAllocationOps';
import type { PlanLedger } from '@/constants/budgetPlan';
import { carriesOver } from '@/constants/budgetPlan';
import { parseIsoDate, todayIso, toIsoDate } from '@/constants/dates';
import { fromMinorUnits, toMinorUnits } from '@/constants/money';
import { createClientId } from '@/constants/offlineQueue';
import { amountToInput, parseCurrencyInput } from '@/constants/utils';
import {
  NEW_SOURCE,
  NO_SOURCE,
  type AllocationFormData,
} from '@/pages/plan/allocationValidations';
import { KIND_ICONS } from '@/pages/plan/utils/allocationKinds';
import type {
  AllocationKind,
  NewPaymentSource,
  PlanAllocation,
} from '@/types/BudgetPlan';

export const initialValues = (
  allocation: PlanAllocation | null,
  ledger: PlanLedger,
  newKind: AllocationKind,
): AllocationFormData => {
  if (null === allocation) {
    return {
      name: '',
      icon: KIND_ICONS[newKind],
      kind: newKind,
      cadence: 'monthly',
      amount: '',
      source: NO_SOURCE,
      newSource: '',
      opening: '',
      target: '',
      targetDate: undefined,
      categoryIds: [],
      billIds: [],
    };
  } else {
    const toInput = (minor: number) =>
      amountToInput(
        fromMinorUnits(minor, ledger.plan.currency),
        ledger.plan.currency,
      );

    return {
      name: allocation.name,
      icon: allocation.icon ?? KIND_ICONS[allocation.kind],
      kind: allocation.kind,
      cadence: allocation.cadence,
      amount: toInput(allocation.amount_minor),
      source: allocation.payment_source_id ?? NO_SOURCE,
      newSource: '',
      opening: toInput(allocation.opening_minor),
      target: targetInput(allocation.target_minor, toInput),
      targetDate: targetDay(allocation.target_date),
      categoryIds: linkedIds(ledger.categories, allocation.id),
      billIds: linkedIds(ledger.recurringExpenses, allocation.id),
    };
  }
};

const targetInput = (
  minor: number | null,
  toInput: (minor: number) => string,
): string => {
  if (null === minor) {
    return '';
  } else {
    return toInput(minor);
  }
};

const targetDay = (day: string | null): Date | undefined => {
  if (null === day) {
    return undefined;
  } else {
    return parseIsoDate(day);
  }
};

const linkedIds = (
  rows: Array<{ id: string; allocation_id?: string | null }>,
  allocationId: string,
): string[] =>
  rows.filter((row) => allocationId === row.allocation_id).map((row) => row.id);

export const toAllocationSave = (
  values: AllocationFormData,
  allocation: PlanAllocation | null,
  ledger: PlanLedger,
): AllocationSave => {
  const before = initialValues(allocation, ledger, values.kind);
  const isCarrying = carriesOver(values.kind);
  const newSource = newSourceOrNull(values);
  const toMinor = (input: string) =>
    toMinorUnits(parseCurrencyInput(input), ledger.plan.currency);

  return {
    id: idOf(allocation),
    isNew: null === allocation,
    newSource,
    draft: {
      name: values.name.trim(),
      icon: values.icon,
      kind: values.kind,
      cadence: cadenceOf(values),
      amount_minor: toMinor(values.amount),
      payment_source_id: sourceIdOrNull(values.source, newSource),
      opening_minor: toMinor(whenOr(isCarrying, values.opening, '')),
      starts_on: startsOn(allocation),
      target_minor: positiveOrNull(
        toMinor(whenOr(isCarrying, values.target, '')),
      ),
      target_date: dayOrNull(isCarrying, values.targetDate),
      position: positionOf(allocation, ledger),
      is_archived: false,
    },
    categoryIds: added(values.categoryIds, before.categoryIds),
    billIds: added(values.billIds, before.billIds),
    removedCategoryIds: added(before.categoryIds, values.categoryIds),
    removedBillIds: added(before.billIds, values.billIds),
  };
};

// Changes the monthly amount and nothing else.
export const toAmountSave = (
  allocation: PlanAllocation,
  amount: number,
  ledger: PlanLedger,
): AllocationSave => {
  const save = toAllocationSave(
    initialValues(allocation, ledger, allocation.kind),
    allocation,
    ledger,
  );

  return { ...save, draft: { ...save.draft, amount_minor: amount } };
};

const added = (after: string[], before: string[]): string[] =>
  after.filter((id) => false === before.includes(id));

const idOf = (allocation: PlanAllocation | null): string => {
  if (null === allocation) {
    return createClientId();
  } else {
    return allocation.id;
  }
};

const startsOn = (allocation: PlanAllocation | null): string => {
  if (null === allocation) {
    return todayIso();
  } else {
    return allocation.starts_on;
  }
};

const positionOf = (
  allocation: PlanAllocation | null,
  ledger: PlanLedger,
): number => {
  if (null === allocation) {
    return ledger.allocations.length;
  } else {
    return allocation.position;
  }
};

const cadenceOf = (values: AllocationFormData) => {
  if ('flexible' === values.kind) {
    return values.cadence;
  } else {
    return 'monthly';
  }
};

const newSourceOrNull = (
  values: AllocationFormData,
): NewPaymentSource | null => {
  if (NEW_SOURCE === values.source) {
    return { id: createClientId(), name: values.newSource.trim() };
  } else {
    return null;
  }
};

const sourceIdOrNull = (
  source: string,
  newSource: NewPaymentSource | null,
): string | null => {
  if (null !== newSource) {
    return newSource.id;
  } else if (NO_SOURCE === source) {
    return null;
  } else {
    return source;
  }
};

const whenOr = (isUsed: boolean, value: string, fallback: string): string => {
  if (isUsed) {
    return value;
  } else {
    return fallback;
  }
};

const positiveOrNull = (minor: number): number | null => {
  if (0 < minor) {
    return minor;
  } else {
    return null;
  }
};

const dayOrNull = (isUsed: boolean, day: Date | undefined): string | null => {
  if (isUsed && undefined !== day) {
    return toIsoDate(day);
  } else {
    return null;
  }
};
