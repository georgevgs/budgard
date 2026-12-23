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
import { countsAsSpending } from '@/constants/spending';
import { sumAmounts } from '@/constants/money';
import { getColorFill } from '@/constants/categoryColor';
import SheetHandle from '@/common/components/common/SheetHandle/SheetHandle';

type CategoryDrillDownProps = {
  isOpen: boolean;
  onClose: () => void;
  categoryName: string;
  categoryColor: string;
  expenses: Expense[];
  totalAmount: number;
};

export const CategoryDrillDown = ({
  isOpen,
  onClose,
  categoryName,
  categoryColor,
  expenses,
  totalAmount,
}: CategoryDrillDownProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const dateLocale = useDateLocale();

  const sortedExpenses = useMemo(
    () =>
      [...expenses].sort(
        (a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime(),
      ),
    [expenses],
  );

  const monthlyBreakdown = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const expense of expenses) {
      const key = format(parseISO(expense.date), 'yyyy-MM');
      if (!countsAsSpending(expense)) {
        continue;
      }
      byMonth.set(key, sumAmounts([byMonth.get(key) ?? 0, expense.amount]));
    }

    return Array.from(byMonth.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, amount]) => ({
        label: format(parseISO(`${key}-01`), 'LLLL', { locale: dateLocale }),
        amount,
      }));
  }, [expenses, dateLocale]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px]" onOpenChange={onClose}>
        <SheetHandle />
        <DialogHeader className="sm:pr-10" data-draggable-area>
          <div className="flex items-center justify-center gap-2.5 sm:justify-start">
            <div
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: categoryColor }}
            />
            <DialogTitle className="min-w-0 text-xl">
              {categoryName}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t('analytics.drillDown.categoryTotal', {
              amount: formatCurrency(totalAmount, defaultCurrency),
              count: expenses.length,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-y-auto max-h-[60dvh]">
          {renderMonthlyBreakdown(
            monthlyBreakdown,
            categoryColor,
            t,
            defaultCurrency,
          )}

          <p className="tile-label mt-5 mb-2">
            {t('analytics.drillDown.allExpenses')}
          </p>
          <div className="space-y-1">
            {sortedExpenses.map((expense) =>
              renderExpenseRow(expense, dateLocale, defaultCurrency),
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const renderMonthlyBreakdown = (
  months: { label: string; amount: number }[],
  color: string,
  t: TranslateFunction,
  currency: string,
) => {
  if (months.length <= 1) {
    return null;
  }

  const max = Math.max(...months.map((m) => m.amount));

  return (
    <div>
      <p className="tile-label mb-2">{t('analytics.drillDown.monthlyTrend')}</p>
      <div className="space-y-1.5">
        {months.map((month) => {
          let width = 0;
          if (max > 0) {
            width = (month.amount / max) * 100;
          }

          return (
            <div
              key={month.label}
              className="flex flex-wrap items-center gap-x-3 gap-y-1"
            >
              <span className="min-w-20 shrink-0 text-xs text-muted-foreground capitalize">
                {month.label}
              </span>
              <div className="h-4 flex-[1_1_6rem] overflow-hidden rounded-full bg-muted/50">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${width}%`,
                    backgroundColor: getColorFill(color),
                  }}
                />
              </div>
              <span className="ml-auto min-w-20 shrink-0 text-right text-xs font-medium tabular-nums">
                {formatCurrency(month.amount, currency)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const renderExpenseRow = (
  expense: Expense,
  dateLocale: Locale,
  currency: string,
) => {
  return (
    <div
      key={expense.id}
      className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-border/30 py-2 last:border-0"
    >
      <div className="min-w-0 flex-[1_1_6rem]">
        <p className="text-sm font-medium truncate">{expense.description}</p>
        <p className="text-xs text-muted-foreground">
          {format(parseISO(expense.date), 'PP', {
            locale: dateLocale,
          })}
          {renderTagInRow(expense)}
        </p>
      </div>
      <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums">
        {formatCurrency(expense.amount, currency)}
      </span>
    </div>
  );
};

const renderTagInRow = (expense: Expense) => {
  if (!expense.tag) {
    return null;
  }

  return <> · {expense.tag.name}</>;
};
