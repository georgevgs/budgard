import { differenceInCalendarDays, format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { CategoryIcon } from '@/common/components/common/CategoryIcon';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { formatCurrency } from '@/constants/utils';
import type { TranslateFunction } from '@/constants/translate';
import type { RecurringExpense } from '@/types/RecurringExpense';
import type {
  UpcomingBills,
  UpcomingEntry,
} from '@/pages/today/utils/upcomingBills';
import { BentoTile, TileLabel } from '@/common/components/bento';

type UpcomingTileProps = {
  upcoming: UpcomingBills;
  currency: string;
};

type Locale = ReturnType<typeof useDateLocale>;

// What is about to leave the account. The week's total is the answer, the
// rows under it say where it goes and when, nearest first.
export const UpcomingTile = ({ upcoming, currency }: UpcomingTileProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const now = new Date();

  if (upcoming.count === 0) {
    return null;
  }

  return (
    <BentoTile
      isWide
      to="/recurring"
      ariaLabel={t('today.upcoming.title')}
      className="p-5"
    >
      <TileLabel>{t('today.tiles.upcoming')}</TileLabel>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="type-figure tabular-nums">
          {formatCurrency(upcoming.total, currency)}
        </span>
        <span className="text-sm text-muted-foreground">
          {t('today.upcoming.count', { count: upcoming.count })}
        </span>
      </p>
      <ul className="mt-5 flex flex-col gap-4">
        {upcoming.items.map((entry) => (
          <UpcomingRow
            key={entry.item.id}
            entry={entry}
            day={describeDay(entry.nextDate, now, dateLocale, t)}
            currency={currency}
          />
        ))}
      </ul>
    </BentoTile>
  );
};

const UpcomingRow = ({
  entry,
  day,
  currency,
}: {
  entry: UpcomingEntry;
  day: string;
  currency: string;
}) => {
  return (
    <li className="flex items-center gap-3.5">
      <span
        aria-hidden="true"
        className="object-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-[32%]"
      >
        <CategoryIcon
          icon={getCategoryIconOrNull(entry.item)}
          className="h-[68%] w-[68%]"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.9rem] font-medium leading-tight">
          {entry.item.description}
        </span>
        <span className="mt-0.5 block truncate text-[0.75rem] leading-tight text-muted-foreground">
          {day}
        </span>
      </span>
      <span className="shrink-0 text-[0.9rem] font-semibold tabular-nums">
        {formatCurrency(entry.item.amount, currency)}
      </span>
    </li>
  );
};

// Inside a week a weekday is unambiguous, and today and tomorrow are the two
// days that need no thought at all.
const describeDay = (
  date: Date,
  now: Date,
  dateLocale: Locale,
  t: TranslateFunction,
): string => {
  const days = differenceInCalendarDays(date, now);

  if (0 === days) {
    return t('today.upcoming.today');
  } else if (1 === days) {
    return t('today.upcoming.tomorrow');
  } else {
    return format(date, 'EEEE', { locale: dateLocale });
  }
};

const getCategoryIconOrNull = (item: RecurringExpense): string | null => {
  if (undefined === item.category) {
    return null;
  } else {
    return item.category.icon;
  }
};
