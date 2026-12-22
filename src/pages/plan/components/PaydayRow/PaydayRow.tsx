import Check from 'lucide-react/dist/esm/icons/check';
import { cn } from '@/constants/utils';

type PaydayRowProps = {
  title: string;
  description: string;
  amount: string;
  isDone: boolean;
  isLocked: boolean;
  onToggle: () => void;
};

const PaydayRow = ({
  title,
  description,
  amount,
  isDone,
  isLocked,
  onToggle,
}: PaydayRowProps) => {
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        disabled={isLocked}
        onClick={onToggle}
        className="flex min-h-16 w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-full border-2',
            circleClassName(isDone),
          )}
        >
          <Check className="size-4" strokeWidth={3} />
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
          <span className="min-w-0 flex-[1_1_6rem]">
            <span className="block text-[0.9375rem] font-semibold">
              {title}
            </span>
            <span className="block text-xs text-muted-foreground">
              {description}
            </span>
          </span>
          <span className="ml-auto shrink-0 text-[0.9375rem] font-[650] tabular-nums">
            {amount}
          </span>
        </span>
      </button>
    </li>
  );
};

export default PaydayRow;

const circleClassName = (isDone: boolean): string => {
  if (isDone) {
    return 'border-foreground bg-foreground text-background';
  } else {
    return 'border-input text-transparent';
  }
};
