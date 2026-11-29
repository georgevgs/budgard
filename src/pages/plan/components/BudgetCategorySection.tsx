import { useTranslation } from 'react-i18next';
import Settings2 from 'lucide-react/dist/esm/icons/settings-2';
import { CategoryIcon } from '@/common/components/common/CategoryIcon';
import { Button } from '@/common/ui/button';
import { formatCurrency, cn } from '@/constants/utils';
import { getColorFill } from '@/constants/categoryColor';
import type { TranslateFunction } from '@/constants/translate';

const WARNING_THRESHOLD = 80;
const EXCEEDED_THRESHOLD = 100;

export type BudgetCategoryRow = {
  id: string;
  name: string;
  color: string;
  icon: string | null;
  cap: number;
  spent: number;
  percent: number;
  remaining: number;
  isOver: boolean;
  isWarning: boolean;
};

type BudgetCategorySectionProps = {
  totalCategoryCount: number;
  rows: BudgetCategoryRow[];
  currency: string;
  onManage: () => void;
};

export const BudgetCategorySection = ({
  totalCategoryCount,
  rows,
  currency,
  onManage,
}: BudgetCategorySectionProps) => {
  const { t } = useTranslation();

  if (totalCategoryCount === 0) {
    return null;
  }

  return (
    <div className="pt-3 mt-1 border-t border-border/50 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="tile-label">
          {t('budget.categoryBudgets.sectionTitle')}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={onManage}
          className="px-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <Settings2 className="h-3.5 w-3.5 mr-1.5" />
          {pickManageLabel(rows.length, t)}
        </Button>
      </div>

      {renderRowsOrEmpty(rows, currency, onManage, t)}
    </div>
  );
};
const pickManageLabel = (rowCount: number, t: TranslateFunction) => {
  if (rowCount === 0) {
    return t('budget.categoryBudgets.add');
  }

  return t('budget.categoryBudgets.manage');
};

const renderRowsOrEmpty = (
  rows: BudgetCategoryRow[],
  currency: string,
  onManage: () => void,
  t: TranslateFunction,
) => {
  if (rows.length === 0) {
    return (
      <button
        type="button"
        onClick={onManage}
        className="flex min-h-11 w-full items-center px-0.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        {t('budget.categoryBudgets.emptyHint')}
      </button>
    );
  }

  return (
    <div className="space-y-1">
      {rows.map((row) => (
        <CategoryBudgetRow key={row.id} row={row} currency={currency} />
      ))}
    </div>
  );
};

// Two lines: the name with a status chip and the amounts, then the bar.
// Status is ink and words, never orange or red: a category near or past its
// limit takes an ink bar and says how far, the rest take a quiet grey bar.
const CategoryBudgetRow = ({
  row,
  currency,
}: {
  row: BudgetCategoryRow;
  currency: string;
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-3.5 py-2">
      <CategoryMark row={row} />
      <span className="flex min-w-0 flex-1 flex-col gap-2.5">
        <span className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[0.9375rem] font-semibold">
              {row.name}
            </span>
            <StatusBadge row={row} currency={currency} />
          </span>
          <span className="shrink-0 text-[0.8125rem] tabular-nums text-muted-foreground">
            {t('budget.categoryBudgets.spentOfCap', {
              spent: formatCurrency(row.spent, currency),
              cap: formatCurrency(row.cap, currency),
            })}
          </span>
        </span>
        <span
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={Math.round(row.percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t('budget.categoryBudgets.progressAria', {
            category: row.name,
            percent: Math.round(row.percent),
          })}
        >
          <span
            className={cn(
              'block h-full rounded-full transition-[width] duration-500',
              getBarClassName(row),
            )}
            style={{ width: `${Math.min(row.percent, 100)}%` }}
          />
        </span>
      </span>
    </div>
  );
};

const getBarClassName = (row: BudgetCategoryRow): string => {
  if (row.isOver || row.isWarning) {
    return 'bg-foreground';
  } else {
    return 'bg-foreground/30';
  }
};

const StatusBadge = ({
  row,
  currency,
}: {
  row: BudgetCategoryRow;
  currency: string;
}) => {
  const { t } = useTranslation();

  if (row.isOver) {
    return (
      <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-foreground px-2 text-[0.6875rem] font-[650] whitespace-nowrap text-background">
        {t('budget.categoryBudgets.overBy', {
          amount: formatCurrency(row.spent - row.cap, currency),
        })}
      </span>
    );
  } else if (row.isWarning) {
    return (
      <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-muted px-2 text-[0.6875rem] font-[650] whitespace-nowrap text-foreground">
        {t('budget.categoryBudgets.leftOver', {
          amount: formatCurrency(row.remaining, currency),
        })}
      </span>
    );
  } else {
    return null;
  }
};

const CategoryMark = ({ row }: { row: BudgetCategoryRow }) => {
  if (null !== row.icon && '' !== row.icon) {
    return (
      <span
        className="object-tile flex size-11 shrink-0 items-center justify-center rounded-[0.875rem]"
        aria-hidden="true"
      >
        <CategoryIcon icon={row.icon} className="size-7" />
      </span>
    );
  } else {
    return (
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: getColorFill(row.color) }}
        aria-hidden="true"
      />
    );
  }
};

export { WARNING_THRESHOLD, EXCEEDED_THRESHOLD };
