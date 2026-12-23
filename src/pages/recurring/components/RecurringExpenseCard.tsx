import { SurfaceCard } from '@/common/components/common/SurfaceCard';
import { Switch } from '@/common/ui/switch';
import { Badge } from '@/common/ui/badge';
import { Button } from '@/common/ui/button';
import Clock from 'lucide-react/dist/esm/icons/clock';
import { RecurringExpenseCardActions } from '@/pages/recurring/components/RecurringExpenseCardActions';
import { CategoryBadge } from '@/pages/recurring/components/CategoryBadge';
import { format } from 'date-fns';
import type { Locale } from 'date-fns';
import { isOneOff } from '@/constants/recurring';
import { cn, formatCurrency } from '@/constants/utils';
import { startOfToday } from '@/constants/dates';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { PriceChange } from '@/pages/recurring/utils/priceChange';
import type { RecurringExpense } from '@/types/RecurringExpense';
import { useTranslation } from 'react-i18next';
import type { TranslateFunction } from '@/constants/translate';

type RecurringExpenseCardProps = {
  expense: RecurringExpense;
  nextOccurrence: Date | null;
  isOverdue: boolean;
  priceChange: PriceChange | null;
  onEdit: (expense: RecurringExpense) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string, active: boolean) => void;
  onUseAmount: (id: string, amount: number) => void;
};

export const RecurringExpenseCard = ({
  expense,
  nextOccurrence,
  isOverdue,
  priceChange,
  onEdit,
  onDelete,
  onToggle,
  onUseAmount,
}: RecurringExpenseCardProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const dateLocale = useDateLocale();
  const isDueBadgeVisible = isOverdue && expense.active;

  return (
    <SurfaceCard
      className={cn(
        'transition-[opacity,background-color] hover:bg-muted/70',
        !expense.active && 'opacity-60 bg-muted/30',
      )}
    >
      <div className="p-4">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <div className="min-w-0 flex-[1_1_6rem]">
            <p className="truncate text-[0.9375rem] font-semibold">
              {expense.description}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {renderCategoryBadge(expense)}
              <Badge variant="secondary" className="text-xs">
                {describeFrequency(expense, t)}
              </Badge>
              <DueBadge
                isVisible={isDueBadgeVisible}
                isLate={isPastDue(nextOccurrence)}
              />
            </div>
            <p className="mt-3 type-figure-sm">
              {formatCurrency(expense.amount, defaultCurrency)}
            </p>
            {renderNextOccurrence(expense, nextOccurrence, dateLocale, t)}
            <PriceChangeNote
              isVisible={null !== priceChange}
              priceChange={priceChange}
              expense={expense}
              onUseAmount={onUseAmount}
            />
          </div>

          <div className="-mt-2 -mr-2 ml-auto flex shrink-0 items-center gap-1">
            <Switch
              checked={expense.active}
              onCheckedChange={(checked) => onToggle(expense.id, checked)}
              aria-label={t('recurring.toggleLabel', {
                description: expense.description,
              })}
            />
            <RecurringExpenseCardActions
              expense={expense}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </div>
        </div>
      </div>
    </SurfaceCard>
  );
};

const PriceChangeNote = ({
  isVisible,
  priceChange,
  expense,
  onUseAmount,
}: {
  isVisible: boolean;
  priceChange: PriceChange | null;
  expense: RecurringExpense;
  onUseAmount: (id: string, amount: number) => void;
}) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();

  if (isVisible && null !== priceChange) {
    const lastAmount = formatCurrency(priceChange.lastAmount, defaultCurrency);

    return (
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-[1_1_6rem] text-xs text-muted-foreground">
          {t(getPriceChangeKey(priceChange.difference), {
            last: lastAmount,
            difference: formatCurrency(
              Math.abs(priceChange.difference),
              defaultCurrency,
            ),
          })}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-auto min-h-11 rounded-[1.375rem] px-4 whitespace-normal"
          aria-label={t('recurring.priceChange.useAmountLabel', {
            amount: lastAmount,
            description: expense.description,
          })}
          onClick={() => onUseAmount(expense.id, priceChange.lastAmount)}
        >
          {t('recurring.priceChange.useAmount', { amount: lastAmount })}
        </Button>
      </div>
    );
  } else {
    return null;
  }
};

const getPriceChangeKey = (difference: number): string => {
  if (0 < difference) {
    return 'recurring.priceChange.more';
  } else {
    return 'recurring.priceChange.less';
  }
};

const renderCategoryBadge = (expense: RecurringExpense) => {
  if (!expense.category) {
    return null;
  }

  return <CategoryBadge category={expense.category} />;
};

const DueBadge = ({
  isVisible,
  isLate,
}: {
  isVisible: boolean;
  isLate: boolean;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
          getDueToneClassName(isLate),
        )}
      >
        {t('recurring.due')}
      </span>
    );
  } else {
    return null;
  }
};

const isPastDue = (nextOccurrence: Date | null): boolean =>
  null !== nextOccurrence && nextOccurrence < startOfToday();

const getDueToneClassName = (isLate: boolean): string => {
  if (isLate) {
    return 'bg-destructive/12 text-destructive-ink';
  } else {
    return 'bg-secondary text-secondary-foreground';
  }
};

const renderNextOccurrence = (
  expense: RecurringExpense,
  nextOccurrence: Date | null,
  dateLocale: Locale,
  t: TranslateFunction,
) => {
  if (!nextOccurrence || !expense.active) {
    return null;
  }

  return (
    <div className="flex items-center mt-1.5 gap-1 text-xs text-muted-foreground">
      <Clock className="h-3 w-3" />
      <span>
        {t('recurring.next', {
          date: format(nextOccurrence, 'PP', { locale: dateLocale }),
        })}
      </span>
    </div>
  );
};

const describeFrequency = (
  expense: RecurringExpense,
  t: TranslateFunction,
): string => {
  const interval = expense.interval_count ?? 1;

  if (isOneOff(expense)) {
    return t('recurring.once');
  } else if (1 < interval) {
    return t('recurring.everyYears', { count: interval });
  } else {
    return t(`recurring.frequencies.${expense.frequency}`, {
      defaultValue: expense.frequency,
    });
  }
};
