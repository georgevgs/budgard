import { useTranslation } from 'react-i18next';
import AllocationRow from '@/pages/plan/components/AllocationRow/AllocationRow';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { ALLOCATION_KINDS } from '@/pages/plan/utils/allocationKinds';
import {
  carriesOver,
  type AllocationMonth,
  type PlanLedger,
  type PlanMonth,
} from '@/constants/budgetPlan';
import {
  neededPerMonth,
  savingTargetOrNull,
  type SavingTarget,
} from '@/constants/planBills';
import type { AllocationKind, PlanAllocation } from '@/types/BudgetPlan';

type AllocationGroupsProps = {
  ledger: PlanLedger;
  month: PlanMonth;
  now: Date;
  format: PlanFormat;
  onSelect: (allocation: PlanAllocation) => void;
};

const AllocationGroups = (props: AllocationGroupsProps) => {
  const { t } = useTranslation();

  return (
    <div className="mt-8 space-y-8">
      {ALLOCATION_KINDS.map((kind) => (
        <AllocationGroup
          key={kind}
          kind={kind}
          items={props.month.allocations.filter(
            (item) => kind === item.allocation.kind,
          )}
          {...props}
        />
      ))}
      <Unassigned
        isVisible={0 !== props.month.unassigned}
        text={t('fullPlan.unassigned', {
          amount: props.format(props.month.unassigned),
        })}
      />
    </div>
  );
};

export default AllocationGroups;

const AllocationGroup = ({
  kind,
  items,
  ledger,
  now,
  format,
  onSelect,
}: AllocationGroupsProps & {
  kind: AllocationKind;
  items: AllocationMonth[];
}) => {
  const { t } = useTranslation();

  if (0 < items.length) {
    return (
      <section>
        <h2 className="type-heading">{t(`fullPlan.kinds.${kind}`)}</h2>
        <ul className="surface-card-flush mt-3.5 divide-y divide-border/40">
          {items.map((item) => {
            const target = targetOrNull(item, ledger, now);

            return (
              <AllocationRow
                key={item.allocation.id}
                item={item}
                target={target}
                needed={neededFor(target, item, now)}
                format={format}
                onSelect={() => onSelect(item.allocation)}
              />
            );
          })}
        </ul>
      </section>
    );
  } else {
    return null;
  }
};

const Unassigned = ({
  isVisible,
  text,
}: {
  isVisible: boolean;
  text: string;
}) => {
  if (isVisible) {
    return <p className="px-1 text-sm text-muted-foreground">{text}</p>;
  } else {
    return null;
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
