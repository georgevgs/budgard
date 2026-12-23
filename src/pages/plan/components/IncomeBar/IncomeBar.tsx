import { cn } from '@/constants/utils';
import { listParts, PART_FILLS } from '@/pages/plan/utils/incomeParts';
import type { PlanGroup } from '@/pages/plan/utils/planGroups';

type IncomeBarProps = {
  groups: PlanGroup[];
  /** Below zero when bills and savings take more than the income. */
  toSpend: number;
};

// The whole income as one bar. The figures beside it say the same in words.
const IncomeBar = ({ groups, toSpend }: IncomeBarProps) => {
  return (
    <div aria-hidden="true" className="flex h-3.5 gap-0.75">
      {listParts(groups).map((part) => (
        <BarPart
          key={part.id}
          size={part.planned}
          fillClassName={PART_FILLS[part.id]}
        />
      ))}
      <BarPart size={toSpend} fillClassName="bg-primary" />
    </div>
  );
};

export default IncomeBar;

const BarPart = ({
  size,
  fillClassName,
}: {
  size: number;
  fillClassName: string;
}) => {
  if (0 < size) {
    return (
      <span
        className={cn(
          'min-w-1 basis-0 rounded-[0.3125rem] transition-[flex-grow] duration-200 motion-reduce:transition-none',
          fillClassName,
        )}
        style={{ flexGrow: size }}
      />
    );
  } else {
    return null;
  }
};
