import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { carriesOver, type AllocationMonth } from '@/constants/budgetPlan';
import type { SavingTarget } from '@/constants/planBills';
import type { TranslateFunction } from '@/constants/translate';
import type { BillProgress } from '@/pages/plan/utils/billProgress';

export type RowFacts = {
  main: string;
  note: string;
  side: string;
  // 0 to 1, a longer bar is always better. Null draws no bar.
  share: number | null;
  // The monthly amount that gets a late target back on time.
  fix: number | null;
};

type RowInput = {
  item: AllocationMonth;
  target: SavingTarget | null;
  /** What each month needs to reach the target in time, 0 without a date. */
  needed: number;
  bills: BillProgress;
  format: PlanFormat;
  toDay: (date: Date) => string;
  t: TranslateFunction;
};

export const describeRow = (input: RowInput): RowFacts => {
  const { item, target } = input;
  if (carriesOver(item.allocation.kind) && null !== target) {
    return describeTarget(input, target);
  } else if (carriesOver(item.allocation.kind)) {
    return describeSaving(input);
  } else if ('fixed' === item.allocation.kind) {
    return describeBills(input);
  } else {
    return describeSpending(input);
  }
};

const describeSpending = ({ item, format, t }: RowInput): RowFacts => ({
  main: leftOrOver(item.left, format, t),
  note: t('fullPlan.row.of', { amount: format(item.planned) }),
  side: '',
  share: item.left / Math.max(item.planned, 1),
  fix: null,
});

const describeBills = (input: RowInput): RowFacts => {
  const { item, format } = input;
  if (0 > item.left) {
    return { ...describeSpending(input), share: null };
  } else {
    return {
      main: format(item.planned),
      note: billNote(input),
      side: '',
      share: null,
      fix: null,
    };
  }
};

const billNote = ({ item, bills, format, toDay, t }: RowInput): string => {
  const { paid, count, next } = bills;
  if (0 === count) {
    return t('fullPlan.row.left', { amount: format(item.left) });
  } else if (null === next) {
    return t('fullPlan.row.paid', { paid, count });
  } else {
    return t('fullPlan.row.paidNext', {
      paid,
      count,
      name: next.name,
      date: toDay(next.date),
    });
  }
};

const describeTarget = (input: RowInput, target: SavingTarget): RowFacts => {
  const { item, needed } = input;
  const isBehind = item.planned < needed;

  return {
    main: balanceOf(input),
    note: targetNote(input, target),
    side: sideOf(target, isBehind, input.t),
    share: item.left / Math.max(target.amount, 1),
    fix: whenBehindOrNull(isBehind, needed),
  };
};

const describeSaving = (input: RowInput): RowFacts => ({
  main: balanceOf(input),
  note: input.t('fullPlan.row.monthly', {
    amount: input.format(input.item.planned),
  }),
  side: '',
  share: null,
  fix: null,
});

const balanceOf = ({ item, format, t }: RowInput): string => {
  if (0 > item.left) {
    return leftOrOver(item.left, format, t);
  } else {
    return t('fullPlan.row.saved', { amount: format(item.left) });
  }
};

// The name is only worth repeating when it is a bill with another name.
const targetNote = (
  { item, format, toDay, t }: RowInput,
  target: SavingTarget,
): string => {
  const amount = format(target.amount);
  if (null === target.date) {
    return t('fullPlan.row.of', { amount });
  } else if (item.allocation.name === target.name) {
    return t('fullPlan.row.ofBy', { amount, date: toDay(target.date) });
  } else {
    return t('fullPlan.row.ofFor', {
      amount,
      name: target.name,
      date: toDay(target.date),
    });
  }
};

const sideOf = (
  target: SavingTarget,
  isBehind: boolean,
  t: TranslateFunction,
): string => {
  if (null === target.date) {
    return '';
  } else if (isBehind) {
    return t('fullPlan.row.behind');
  } else {
    return t('fullPlan.row.onTrack');
  }
};

const whenBehindOrNull = (isBehind: boolean, needed: number): number | null => {
  if (isBehind) {
    return needed;
  } else {
    return null;
  }
};

export const leftOrOver = (
  left: number,
  format: PlanFormat,
  t: TranslateFunction,
): string => {
  if (0 > left) {
    return t('fullPlan.row.over', { amount: format(-left) });
  } else {
    return t('fullPlan.row.left', { amount: format(left) });
  }
};
