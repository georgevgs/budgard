import { useTranslation } from 'react-i18next';
import {
  useCategoryBudgetsData,
  useDataConfig,
} from '@/common/contexts/DataContext';
import { cn, formatCurrency } from '@/constants/utils';
import type { CategoryRow } from '@/pages/analytics/hooks/useAnalyticsData';
import { BentoTile } from '@/common/components/bento';
import type { CategoryBudget } from '@/types/CategoryBudget';

type WhereItWentTileProps = {
  breakdown: CategoryRow[];
  year: number;
  /** Month of the year whose spending is checked against category budgets,
   *  or null when the year on screen is not the current one. */
  currentMonthIndex: number | null;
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

// The year's spending as one bar and its five biggest names, in greys. The
// one category the user can act on, the one past its budget this month, is
// the only orange, and its name steps up a weight.
export const WhereItWentTile = ({
  breakdown,
  year,
  currentMonthIndex,
  onCategoryClick,
}: WhereItWentTileProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const budgets = useCategoryBudgetsData();
  const positive = breakdown.filter((row) => row.amount > 0);
  const leaders = positive.slice(0, TOP);
  const total = positive.reduce((sum, row) => sum + row.amount, 0);
  const actionableId = findOverBudgetIdOrNull(
    leaders,
    budgets,
    currentMonthIndex,
  );

  if (0 < leaders.length) {
    return (
      <BentoTile tone="bare" isWide>
        <h2 className="type-heading mb-3.5">
          {t('analytics.tile.whereItWent', { year })}
        </h2>
        <div className="tile pt-5 pb-2">
          <div className="mx-4.5 mb-2.5 flex h-3 gap-0.75" aria-hidden="true">
            {leaders.map((row, index) => (
              <span
                key={row.id}
                className={cn(
                  'rounded-[4px]',
                  toneFor(row.id, index, actionableId),
                )}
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
                className={cn(
                  'size-2.5 shrink-0 rounded-[3px]',
                  toneFor(row.id, index, actionableId),
                )}
              />
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                <span
                  className={cn(
                    'min-w-0 flex-[1_1_6rem] truncate text-[0.9375rem]',
                    weightFor(row.id, actionableId),
                  )}
                >
                  {row.name}
                </span>
                <span className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3">
                  <span className="min-w-10 text-right text-[0.8125rem] text-muted-foreground tabular-nums">
                    {Math.round(toShare(row.amount, total))}%
                  </span>
                  <span className="min-w-24 text-right text-[0.9375rem] font-semibold tabular-nums">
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

const toneFor = (
  id: string,
  index: number,
  actionableId: string | null,
): string => {
  if (id === actionableId) {
    return 'bg-primary';
  } else {
    return GREYS[index];
  }
};

const weightFor = (id: string, actionableId: string | null): string => {
  if (id === actionableId) {
    return 'font-[650]';
  } else {
    return 'font-medium';
  }
};

// The biggest category whose spending this month has gone past its own
// budget. Only the current year has a "this month" to check.
const findOverBudgetIdOrNull = (
  rows: CategoryRow[],
  budgets: CategoryBudget[],
  monthIndex: number | null,
): string | null => {
  if (null === monthIndex) {
    return null;
  }

  const over = rows.find((row) => {
    const budget = budgets.find((entry) => entry.category_id === row.id);

    return (
      undefined !== budget &&
      0 < budget.monthly_amount &&
      row.monthlyAmounts[monthIndex] > budget.monthly_amount
    );
  });

  if (undefined === over) {
    return null;
  } else {
    return over.id;
  }
};
