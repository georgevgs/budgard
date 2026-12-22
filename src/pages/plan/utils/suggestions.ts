import { addYears, startOfDay } from 'date-fns';
import { getCategoryEmoji } from '@/constants/categoryEmoji';
import {
  resolveAllocationIdOrNull,
  type AllocationMonth,
  type PlanLedger,
} from '@/constants/budgetPlan';
import { fromMinorUnits, toMinorUnits } from '@/constants/money';
import {
  billsPerMonth,
  neededPerMonth,
  nextBillOrNull,
  type SavingTarget,
} from '@/constants/planBills';
import type { TranslateFunction } from '@/constants/translate';
import { amountToInput } from '@/constants/utils';
import type { AllocationFormData } from '@/pages/plan/allocationValidations';
import { initialValues } from '@/pages/plan/utils/allocationForm';
import { KIND_ICONS } from '@/pages/plan/utils/allocationKinds';
import type { PlanGroupId } from '@/pages/plan/utils/planGroups';
import { getRecentCategoryAverages } from '@/pages/plan/utils/recentCategoryAverages';
import { isOccasional } from '@/pages/plan/utils/starterPlan';
import type { AllocationKind } from '@/types/BudgetPlan';
import type { RecurringExpense } from '@/types/RecurringExpense';

export type Suggestion = {
  id: string;
  basis:
    | { kind: 'average' }
    | { kind: 'bill'; amount: number; date: Date }
    | { kind: 'emergency' }
    | { kind: 'ask' };
  // Null when only the user knows the amount, the form asks for it.
  amount: number | null;
  values: AllocationFormData;
};

const LIMIT = 6;
const NAME_LIMIT = 60;

// What a group does not cover yet, made from rows the app already has.
export const listSuggestions = (
  group: PlanGroupId,
  ledger: PlanLedger,
  now: Date,
  t: TranslateFunction,
): Suggestion[] => {
  if ('spending' === group) {
    return suggestSpending(ledger, now).slice(0, LIMIT);
  } else if ('bills' === group) {
    return suggestBills(ledger, now).slice(0, LIMIT);
  } else {
    return suggestSavings(ledger, now, t);
  }
};

const isCovered = (
  allocationId: string | null | undefined,
  ledger: PlanLedger,
): boolean =>
  ledger.allocations.some(
    (item) => false === item.is_archived && allocationId === item.id,
  );

// Only spending that no allocation pays for counts, a bill filed under the
// category is already planned.
const suggestSpending = (ledger: PlanLedger, now: Date): Suggestion[] => {
  const { currency } = ledger.plan;
  const rows = ledger.expenses.map((expense) => {
    const paidBy = resolveAllocationIdOrNull(
      expense,
      ledger.recurringExpenses,
      ledger.categories,
    );
    if (isCovered(paidBy, ledger)) {
      return { ...expense, category_id: null };
    } else {
      return expense;
    }
  });
  const averages = getRecentCategoryAverages(rows, now, currency);

  return ledger.categories
    .filter((category) => 'income' !== category.type)
    .filter((category) => 'savings' !== category.kind)
    .filter((category) => false === isCovered(category.allocation_id, ledger))
    .filter((category) => averages.has(category.id))
    .map((category) => {
      const amount = toMinorUnits(averages.get(category.id) ?? 0, currency);

      return {
        id: category.id,
        basis: { kind: 'average' } as const,
        amount,
        values: valuesFor(ledger, 'flexible', amount, {
          name: category.name,
          icon: getCategoryEmoji(category),
          categoryIds: [category.id],
        }),
      };
    })
    .sort((left, right) => right.amount - left.amount);
};

const suggestBills = (ledger: PlanLedger, now: Date): Suggestion[] => {
  const { currency } = ledger.plan;

  return ledger.recurringExpenses
    .filter((bill) => bill.active)
    .filter((bill) => false === isCovered(bill.allocation_id, ledger))
    .map((bill) => ({ bill, next: nextBillOrNull([bill], now, currency) }))
    .map(({ bill, next }) => {
      if (null === next || null === next.date) {
        return null;
      } else {
        const kind = billKind(bill);
        const amount = monthlyFor(bill, next, now, currency);

        return {
          id: bill.id,
          basis: {
            kind: 'bill',
            amount: next.amount,
            date: next.date,
          } as const,
          amount,
          values: valuesFor(ledger, kind, amount, {
            name: bill.description,
            billIds: [bill.id],
          }),
        };
      }
    })
    .filter((item) => null !== item)
    .sort(
      (left, right) => left.basis.date.getTime() - right.basis.date.getTime(),
    );
};

const billKind = (bill: RecurringExpense): AllocationKind => {
  if (isOccasional(bill)) {
    return 'reserve';
  } else {
    return 'fixed';
  }
};

// A yearly bill has less than a year to go, so an even share would be late.
const monthlyFor = (
  bill: RecurringExpense,
  next: SavingTarget,
  now: Date,
  currency: string,
): number => {
  if (isOccasional(bill)) {
    return neededPerMonth(next, NOTHING_SAVED, now);
  } else {
    return billsPerMonth([bill], currency);
  }
};

const NOTHING_SAVED: Pick<AllocationMonth, 'left' | 'funded'> = {
  left: 0,
  funded: 0,
};

const EMERGENCY_MONTHS = 3;

const suggestSavings = (
  ledger: PlanLedger,
  now: Date,
  t: TranslateFunction,
): Suggestion[] => {
  const name = t('fullPlan.addSheet.emergency');
  const isTaken = ledger.allocations.some(
    (item) => false === item.is_archived && name === item.name,
  );
  const target =
    EMERGENCY_MONTHS *
    billsPerMonth(
      ledger.recurringExpenses.filter((bill) => bill.active),
      ledger.plan.currency,
    );
  const asked = [
    ask(ledger, 'investment', t('fullPlan.addSheet.invest'), '📈'),
    ask(ledger, 'goal', t('fullPlan.addSheet.trip'), '✈️'),
  ];
  if (isTaken || 0 === target) {
    return asked;
  } else {
    const date = addYears(startOfDay(now), 1);
    const amount = neededPerMonth(
      { name, date, amount: target },
      NOTHING_SAVED,
      now,
    );

    return [
      {
        id: 'emergency',
        basis: { kind: 'emergency' },
        amount,
        values: valuesFor(ledger, 'goal', amount, {
          name,
          icon: '🛡️',
          target: inputOf(target, ledger),
          targetDate: date,
        }),
      },
      ...asked,
    ];
  }
};

const ask = (
  ledger: PlanLedger,
  kind: AllocationKind,
  name: string,
  icon: string,
): Suggestion => ({
  id: kind,
  basis: { kind: 'ask' },
  amount: null,
  values: { ...initialValues(null, ledger, kind), name, icon },
});

const valuesFor = (
  ledger: PlanLedger,
  kind: AllocationKind,
  amount: number,
  fields: Partial<AllocationFormData> & { name: string },
): AllocationFormData => ({
  ...initialValues(null, ledger, kind),
  icon: KIND_ICONS[kind],
  amount: inputOf(amount, ledger),
  ...fields,
  name: fields.name.slice(0, NAME_LIMIT),
});

const inputOf = (minor: number, ledger: PlanLedger): string =>
  amountToInput(
    fromMinorUnits(minor, ledger.plan.currency),
    ledger.plan.currency,
  );
