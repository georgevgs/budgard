import Plus from 'lucide-react/dist/esm/icons/plus';
import { useTranslation } from 'react-i18next';
import AllocationRow from '@/pages/plan/components/AllocationRow/AllocationRow';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import {
  carriesOver,
  type AllocationMonth,
  type PlanLedger,
} from '@/constants/budgetPlan';
import {
  neededPerMonth,
  savingTargetOrNull,
  type SavingTarget,
} from '@/constants/planBills';
import type { TranslateFunction } from '@/constants/translate';
import { billProgressOf } from '@/pages/plan/utils/billProgress';
import {
  groupHeadingId,
  type PlanGroup,
  type PlanGroupId,
} from '@/pages/plan/utils/planGroups';
import { describeRow, type RowFacts } from '@/pages/plan/utils/rowFacts';
import { formatDay } from '@/pages/plan/utils/formatDay';
import type { PlanAllocation } from '@/types/BudgetPlan';

type AllocationGroupsProps = {
  ledger: PlanLedger;
  groups: PlanGroup[];
  /** Spent this month without a limit on it. */
  unlimited: number;
  toSpend: number;
  now: Date;
  format: PlanFormat;
  onSelect: (allocation: PlanAllocation) => void;
  onAdd: (group: PlanGroupId) => void;
  onAmountChange: (allocation: PlanAllocation, amount: number) => void;
};

const AllocationGroups = (props: AllocationGroupsProps) => {
  return (
    <div className="mt-7 space-y-7">
      {props.groups.map((group) => (
        <AllocationGroup key={group.id} group={group} {...props} />
      ))}
    </div>
  );
};

export default AllocationGroups;

const AllocationGroup = ({
  group,
  ledger,
  unlimited,
  toSpend,
  now,
  format,
  onSelect,
  onAdd,
  onAmountChange,
}: AllocationGroupsProps & { group: PlanGroup }) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const factsOf = (item: AllocationMonth): RowFacts => {
    const target = targetOrNull(item, ledger, now);

    return describeRow({
      item,
      target,
      needed: neededFor(target, item, now),
      bills: billProgressOf(item.allocation.id, ledger, now),
      format,
      toDay: (date) => formatDay(date, now, dateLocale),
      t,
    });
  };

  return (
    <section>
      <div className="flex flex-wrap items-center gap-x-2">
        <h2
          id={groupHeadingId(group.id)}
          tabIndex={-1}
          className="min-w-0 flex-[1_1_7rem] scroll-mt-16 type-heading outline-none"
        >
          {t(`fullPlan.groups.${group.id}.title`)}
        </h2>
        <span className="ml-auto flex items-center gap-1">
          <span className="text-sm tabular-nums text-muted-foreground">
            {totalOf(group, format, t)}
          </span>
          <button
            type="button"
            aria-label={t(`fullPlan.groups.${group.id}.add`)}
            onClick={() => onAdd(group.id)}
            className="-mr-2.5 flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus className="size-5.5" aria-hidden="true" />
          </button>
        </span>
      </div>
      <GroupRows
        items={group.items}
        emptyText={t(`fullPlan.groups.${group.id}.empty`)}
        factsOf={factsOf}
        format={format}
        onSelect={onSelect}
        onAmountChange={onAmountChange}
      />
      <LimitNotes
        isVisible={hasLimits(group)}
        unlimited={unlimited}
        excess={group.planned - toSpend}
        format={format}
      />
    </section>
  );
};

const GroupRows = ({
  items,
  emptyText,
  factsOf,
  format,
  onSelect,
  onAmountChange,
}: Pick<AllocationGroupsProps, 'format' | 'onSelect' | 'onAmountChange'> & {
  items: AllocationMonth[];
  emptyText: string;
  factsOf: (item: AllocationMonth) => RowFacts;
}) => {
  if (0 < items.length) {
    return (
      <ul className="surface-card-flush mt-1.5 divide-y divide-border/40">
        {items.map((item) => (
          <AllocationRow
            key={item.allocation.id}
            allocation={item.allocation}
            facts={factsOf(item)}
            format={format}
            onSelect={() => onSelect(item.allocation)}
            onFix={(amount) => onAmountChange(item.allocation, amount)}
          />
        ))}
      </ul>
    );
  } else {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }
};

const hasLimits = (group: PlanGroup): boolean =>
  'spending' === group.id && 0 < group.items.length;

// What the limits do not say by themselves: spending outside them, and limits
// that promise more than there is.
const LimitNotes = ({
  isVisible,
  unlimited,
  excess,
  format,
}: {
  isVisible: boolean;
  unlimited: number;
  excess: number;
  format: PlanFormat;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="mt-2.5 space-y-1 px-1 text-sm text-muted-foreground">
        <Note
          isVisible={0 !== unlimited}
          text={t('fullPlan.limits.other', { amount: format(unlimited) })}
        />
        <Note
          isVisible={0 < excess}
          text={t('fullPlan.limits.over', { amount: format(excess) })}
        />
      </div>
    );
  } else {
    return null;
  }
};

const Note = ({ isVisible, text }: { isVisible: boolean; text: string }) => {
  if (isVisible) {
    return <p>{text}</p>;
  } else {
    return null;
  }
};

// Limits show no total, it would read as a second figure to spend.
const totalOf = (
  group: PlanGroup,
  format: PlanFormat,
  t: TranslateFunction,
): string => {
  if (0 === group.items.length || 'spending' === group.id) {
    return '';
  } else {
    return t('fullPlan.row.monthly', { amount: format(group.planned) });
  }
};

const targetOrNull = (
  item: AllocationMonth,
  ledger: PlanLedger,
  now: Date,
): SavingTarget | null => {
  if (carriesOver(item.allocation.kind)) {
    const bills = ledger.recurringExpenses.filter(
      (bill) => item.allocation.id === bill.allocation_id,
    );

    return savingTargetOrNull(item, bills, now, ledger.plan.currency);
  } else {
    return null;
  }
};

const neededFor = (
  target: SavingTarget | null,
  item: AllocationMonth,
  now: Date,
): number => {
  if (null === target) {
    return 0;
  } else {
    return neededPerMonth(target, item, now);
  }
};
