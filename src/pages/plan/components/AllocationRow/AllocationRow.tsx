import { format as formatDate } from 'date-fns';
import { useTranslation } from 'react-i18next';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import ProgressTrack from '@/common/components/common/ProgressTrack/ProgressTrack';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { KIND_ICONS } from '@/pages/plan/utils/allocationKinds';
import { carriesOver, type AllocationMonth } from '@/constants/budgetPlan';
import type { SavingTarget } from '@/constants/planBills';
import type { TranslateFunction } from '@/constants/translate';

type AllocationRowProps = {
  item: AllocationMonth;
  target: SavingTarget | null;
  /** What each month needs to reach the target in time, 0 without a date. */
  needed: number;
  format: PlanFormat;
  onSelect: () => void;
};

const AllocationRow = ({
  item,
  target,
  needed,
  format,
  onSelect,
}: AllocationRowProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const { allocation } = item;

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className="group flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <ObjectTile emoji={allocation.icon ?? KIND_ICONS[allocation.kind]} />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className="min-w-0 flex-[1_1_6rem] text-[0.9375rem] font-semibold">
              {allocation.name}
            </span>
            <span className="ml-auto shrink-0 text-[0.9375rem] font-[650] tabular-nums">
              {format(item.planned)}
            </span>
          </span>
          <ProgressTrack
            share={shareOf(item, target)}
            fillClassName="bg-foreground"
          />
          <span className="text-xs leading-snug text-muted-foreground">
            {describe(item, target, format, t)}
            <TargetNote
              isVisible={hasDate(target)}
              text={describeTarget(item, target, needed, format, t, (date) =>
                formatDate(date, 'd LLL yyyy', { locale: dateLocale }),
              )}
            />
          </span>
        </span>
      </button>
    </li>
  );
};

export default AllocationRow;

const TargetNote = ({
  isVisible,
  text,
}: {
  isVisible: boolean;
  text: string;
}) => {
  if (isVisible) {
    return <span className="block">{text}</span>;
  } else {
    return null;
  }
};

const hasDate = (target: SavingTarget | null): boolean =>
  null !== target && null !== target.date;

const shareOf = (
  item: AllocationMonth,
  target: SavingTarget | null,
): number => {
  if (carriesOver(item.allocation.kind) && null !== target) {
    return item.left / Math.max(target.amount, 1);
  } else if (carriesOver(item.allocation.kind)) {
    return item.funded / Math.max(item.planned, 1);
  } else {
    return item.spent / Math.max(item.planned, 1);
  }
};

const describe = (
  item: AllocationMonth,
  target: SavingTarget | null,
  format: PlanFormat,
  t: TranslateFunction,
): string => {
  if (0 > item.left) {
    return t('fullPlan.row.over', { amount: format(-item.left) });
  } else if (carriesOver(item.allocation.kind) && null !== target) {
    return t('fullPlan.row.savedOf', {
      amount: format(item.left),
      target: format(target.amount),
    });
  } else if (carriesOver(item.allocation.kind)) {
    return t('fullPlan.row.saved', { amount: format(item.left) });
  } else {
    return t('fullPlan.row.left', { amount: format(item.left) });
  }
};

const describeTarget = (
  item: AllocationMonth,
  target: SavingTarget | null,
  needed: number,
  format: PlanFormat,
  t: TranslateFunction,
  toDay: (date: Date) => string,
): string => {
  if (null === target || null === target.date) {
    return '';
  }

  const due = { name: target.name, date: toDay(target.date) };
  if (item.planned < needed) {
    return t('fullPlan.row.behind', { ...due, amount: format(needed) });
  } else {
    return t('fullPlan.row.onTrack', due);
  }
};
