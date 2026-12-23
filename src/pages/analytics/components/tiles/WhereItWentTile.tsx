import { useTranslation } from 'react-i18next';
import { useDataConfig } from '@/common/contexts/DataContext';
import { cn, formatCurrency } from '@/constants/utils';
import type { CategoryRow } from '@/pages/analytics/hooks/useAnalyticsData';
import { BentoTile } from '@/common/components/bento';

type WhereItWentTileProps = {
  breakdown: CategoryRow[];
  year: number;
  onCategoryClick: (category: CategoryRow) => void;
};

const TOP = 5;

// From ink down to a pale grey, one step per row. The composition reads by
// rank, and no category borrows a status colour or its own picker hue here.
const GREYS = [
  'bg-foreground',
  'bg-foreground/70',
  'bg-foreground/45',
  'bg-foreground/28',
  'bg-foreground/15',
];

// The year's spending as one bar and its five biggest names, in greys.
export const WhereItWentTile = ({
  breakdown,
  year,
  onCategoryClick,
}: WhereItWentTileProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const positive = breakdown.filter((row) => row.amount > 0);
  const leaders = positive.slice(0, TOP);
  const total = positive.reduce((sum, row) => sum + row.amount, 0);

  if (0 < leaders.length) {
    return (
      <BentoTile tone="bare">
        <h2 className="type-heading mb-3.5">
          {t('analytics.tile.whereItWent', { year })}
        </h2>
        <div className="tile pt-5 pb-2">
          <div className="mx-4.5 mb-2.5 flex h-3 gap-0.75" aria-hidden="true">
            {leaders.map((row, index) => (
              <span
                key={row.id}
                className={cn('rounded-[4px]', GREYS[index])}
                style={{ width: `${toShare(row.amount, total)}%` }}
              />
            ))}
          </div>
          {leaders.map((row, index) => (
            <button
              key={row.id}
              type="button"
              onClick={() => onCategoryClick(row)}
              className="flex w-full cursor-pointer items-center gap-3 px-4.5 py-2.75 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span
                aria-hidden="true"
                className={cn('size-2.5 shrink-0 rounded-[3px]', GREYS[index])}
              />
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="min-w-0 flex-[1_1_6rem] truncate text-[0.9375rem] font-medium">
                  {row.name}
                </span>
                <span className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3">
                  <span className="min-w-8 text-right text-[0.8125rem] text-muted-foreground tabular-nums">
                    {Math.round(toShare(row.amount, total))}%
                  </span>
                  <span className="min-w-20 text-right text-[0.9375rem] font-semibold tabular-nums">
                    {formatCurrency(row.amount, defaultCurrency)}
                  </span>
                </span>
              </span>
            </button>
          ))}
        </div>
      </BentoTile>
    );
  } else {
    return null;
  }
};

const toShare = (amount: number, total: number): number => {
  if (total <= 0) {
    return 0;
  } else {
    return (amount / total) * 100;
  }
};
