import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';

type PlanActionRowProps = {
  title: string;
  description: string;
  emoji: string;
  isDisabled: boolean;
  onSelect: () => void;
};

// The button twin of PlanOverviewCard, for a row that acts instead of
// leading to another screen.
const PlanActionRow = ({
  title,
  description,
  emoji,
  isDisabled,
  onSelect,
}: PlanActionRowProps) => {
  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onSelect}
      className="group flex min-h-18 w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
    >
      <ObjectTile emoji={emoji} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRight
        className="h-4 w-4 shrink-0 text-muted-foreground/70"
        aria-hidden="true"
      />
    </button>
  );
};

export default PlanActionRow;
