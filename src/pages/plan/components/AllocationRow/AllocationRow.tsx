import { useTranslation } from 'react-i18next';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import ProgressTrack from '@/common/components/common/ProgressTrack/ProgressTrack';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { Button } from '@/common/ui/button';
import { KIND_ICONS } from '@/pages/plan/utils/allocationKinds';
import type { RowFacts } from '@/pages/plan/utils/rowFacts';
import type { PlanAllocation } from '@/types/BudgetPlan';

type AllocationRowProps = {
  allocation: PlanAllocation;
  facts: RowFacts;
  format: PlanFormat;
  onSelect: () => void;
  onFix: (amount: number) => void;
};

const AllocationRow = ({
  allocation,
  facts,
  format,
  onSelect,
  onFix,
}: AllocationRowProps) => {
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
            <span className="ml-auto max-w-full text-right text-[0.9375rem] font-[650] tabular-nums">
              {facts.main}
            </span>
          </span>
          <RowBar share={facts.share} />
          <span className="flex flex-wrap gap-x-3 text-xs leading-snug text-muted-foreground">
            <span className="min-w-0 flex-[1_1_6rem]">{facts.note}</span>
            <RowSide text={facts.side} />
          </span>
        </span>
      </button>
      <RowFix amount={facts.fix} format={format} onFix={onFix} />
    </li>
  );
};

export default AllocationRow;

const RowBar = ({ share }: { share: number | null }) => {
  if (null === share) {
    return null;
  } else {
    return <ProgressTrack share={share} fillClassName="bg-foreground" />;
  }
};

const RowSide = ({ text }: { text: string }) => {
  if ('' === text) {
    return null;
  } else {
    return <span className="ml-auto max-w-full text-right">{text}</span>;
  }
};

const RowFix = ({
  amount,
  format,
  onFix,
}: {
  amount: number | null;
  format: PlanFormat;
  onFix: (amount: number) => void;
}) => {
  const { t } = useTranslation();

  if (null === amount) {
    return null;
  } else {
    return (
      <div className="pr-4 pb-4 pl-[4.375rem]">
        <Button
          type="button"
          variant="secondary"
          onClick={() => onFix(amount)}
          className="h-auto min-h-11 rounded-[1.375rem] px-4 py-2 leading-snug whitespace-normal"
        >
          {t('fullPlan.row.fix', { amount: format(amount) })}
        </Button>
      </div>
    );
  }
};
