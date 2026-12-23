import { useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import type { Locale } from 'date-fns';
import { useTranslation } from 'react-i18next';
import type { TranslateFunction } from '@/constants/translate';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/common/ui/dialog';
import { formatCurrency } from '@/constants/utils';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { Expense } from '@/types/Expense';
import { countsAsSpending, sumSpending } from '@/constants/spending';
import { sumAmounts } from '@/constants/money';
import type { Category } from '@/types/Category';
import { getColorFill } from '@/constants/categoryColor';
import SheetHandle from '@/common/components/common/SheetHandle/SheetHandle';

type MonthDrillDownProps = {
  isOpen: boolean;
  onClose: () => void;
  monthKey: string;
  expenses: Expense[];
  categories: Category[];
};

export const MonthDrillDown = ({
  isOpen,
  onClose,
  monthKey,
  expenses,
  categories,
}: MonthDrillDownProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const dateLocale = useDateLocale();

  const monthExpenses = useMemo(
    () =>
      expenses.filter((e) => format(parseISO(e.date), 'yyyy-MM') === monthKey),
    [expenses, monthKey],
  );

  const totalAmount = useMemo(
    () => sumSpending(monthExpenses),
    [monthExpenses],
  );

  const categoryBreakdown = useMemo(() => {
    const byCategory = new Map<string | null, number>();
    for (const expense of monthExpenses) {
      const key = expense.category_id ?? null;
      if (!countsAsSpending(expense)) {
        continue;
      }
      byCategory.set(
        key,
        sumAmounts([byCategory.get(key) ?? 0, expense.amount]),
      );
    }

    return Array.from(byCategory.entries())
      .map(([categoryId, amount]) => {
        let category: Category | undefined | null = null;
        if (categoryId) {
          category = categories.find((c) => c.id === categoryId);
        }

        return {
          id: categoryId ?? 'uncategorized',
          name: category?.name ?? t('analytics.drillDown.uncategorized'),
          color: category?.color ?? 'hsl(var(--muted-foreground))',
          amount,
          count: monthExpenses.filter(
            (e) => (e.category_id ?? null) === categoryId,
          ).length,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [monthExpenses, categories, t]);

  let monthLabel = '';
  if (monthKey) {
    monthLabel = format(parseISO(`${monthKey}-01`), 'LLLL yyyy', {
      locale: dateLocale,
    });
  }

  const topExpenses = useMemo(
    () => [...monthExpenses].sort((a, b) => b.amount - a.amount).slice(0, 5),
    [monthExpenses],
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px]" onOpenChange={onClose}>
        <SheetHandle />
        <DialogHeader className="sm:pr-10" data-draggable-area>
          <DialogTitle className="text-xl capitalize">{monthLabel}</DialogTitle>
          <DialogDescription>
            {t('analytics.drillDown.monthTotal', {
              amount: formatCurrency(totalAmount, defaultCurrency),
              count: monthExpenses.length,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-y-auto max-h-[60dvh]">
          {renderCategoryBreakdown(
            categoryBreakdown,
            totalAmount,
            t,
            defaultCurrency,
          )}
          {renderTopExpenses(topExpenses, dateLocale, t, defaultCurrency)}
        </div>
      </DialogContent>
    </Dialog>
  );
};

const renderCategoryBreakdown = (
  breakdown: {
    id: string;
    name: string;
    color: string;
    amount: number;
    count: number;
  }[],
  totalAmount: number,
  t: TranslateFunction,
  currency: string,
) => {
  if (breakdown.length === 0) {
    return null;
  }

  return (
    <div>
      <p className="tile-label mb-2">{t('analytics.drillDown.byCategory')}</p>
      <div className="space-y-2">
        {breakdown.map((cat) => {
          let pct = 0;
          if (totalAmount > 0) {
            pct = (cat.amount / totalAmount) * 100;
          }

          return (
            <div key={cat.id} className="flex items-center gap-3">
              <div
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: getColorFill(cat.color) }}
              />
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="min-w-0 flex-[1_1_6rem] truncate text-sm">
                  {cat.name}
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-3">
                  <span className="text-sm font-semibold tabular-nums">
                    {formatCurrency(cat.amount, currency)}
                  </span>
                  <span className="min-w-8 text-right text-xs text-muted-foreground tabular-nums">
                    {Math.round(pct)}%
                  </span>
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const renderTopExpenses = (
  expenses: Expense[],
  dateLocale: Locale,
  t: TranslateFunction,
  currency: string,
) => {
  if (expenses.length === 0) {
    return null;
  }

  return (
    <div className="mt-5">
      <p className="tile-label mb-2">{t('analytics.drillDown.topExpenses')}</p>
      <div className="space-y-1">
        {expenses.map((expense) => (
          <div
            key={expense.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-border/30 py-2 last:border-0"
          >
            <div className="min-w-0 flex-[1_1_6rem]">
              <div className="flex items-center gap-1.5">
                {renderCategoryDot(expense)}
                <p className="text-sm font-medium truncate">
                  {expense.description}
                </p>
              </div>
              <p className="text-xs ml-3.5 text-muted-foreground">
                {format(parseISO(expense.date), 'd MMM', {
                  locale: dateLocale,
                })}
                {renderCategoryName(expense)}
              </p>
            </div>
            <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums">
              {formatCurrency(expense.amount, currency)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const renderCategoryDot = (expense: Expense) => {
  if (!expense.category) {
    return null;
  }

  return (
    <div
      className="w-2 h-2 rounded-full shrink-0"
      style={{ backgroundColor: getColorFill(expense.category.color) }}
    />
  );
};

const renderCategoryName = (expense: Expense) => {
  if (!expense.category) {
    return null;
  }

  return <> · {expense.category.name}</>;
};
