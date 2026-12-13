import { InsightIcon } from '@/common/components/common/InsightIcon';
import type { Insight } from '@/pages/today/hooks/useSpendingInsights';
import { BentoTile } from '@/common/components/bento';

type InsightTileProps = {
  insight: Insight | null;
};

// One thing worth noticing, on a plain tile. An observation is not a number,
// so it should not compete with the ones around it for the eye.
export const InsightTile = ({ insight }: InsightTileProps) => {
  if (insight === null) {
    return null;
  }

  return (
    <BentoTile
      isWide
      to="/trends"
      ariaLabel={insight.text}
      className="flex items-center gap-3 p-4"
    >
      <InsightIcon icon={insight.icon} className="h-4.5 w-4.5 shrink-0" />
      <p className="text-[0.78rem] leading-snug text-foreground">
        {insight.text}
      </p>
    </BentoTile>
  );
};
