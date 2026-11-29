import { differenceInCalendarDays, format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CategoryIcon } from '@/common/components/common/CategoryIcon';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { formatCurrency } from '@/constants/utils';
import type { TranslateFunction } from '@/constants/translate';
import type { RecurringExpense } from '@/types/RecurringExpense';
import type {
  UpcomingBills,
  UpcomingEntry,
} from '@/pages/today/utils/upcomingBills';
import { BentoTile } from '@/common/components/bento';

type UpcomingTileProps = {
  upcoming: UpcomingBills;
  currency: string;
};

type Locale = ReturnType<typeof useDateLocale>;

// What is about to leave the account, as a row of cards that runs off the
// right edge of the screen, nearest first. The last card bleeding past the
// gutter is what says the row scrolls.
export const UpcomingTile = ({ upcoming, currency }: UpcomingTileProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const now = new Date();

  if (upcoming.count === 0) {
    return null;
  }

  return (
    <BentoTile tone="bare" isWide className="mt-5">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="type-heading">{t('today.upcoming.title')}</h2>
        <Link
          to="/plan"
          viewTransition
          className="rounded-full text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('today.upcoming.seePlan')}
        </Link>
      </div>
      <ul className="scrollbar-none -mx-5 -my-4 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 py-4">
        {upcoming.items.map((entry) => (
          <UpcomingCard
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

const UpcomingCard = ({
  entry,
  day,
  currency,
}: {
  entry: UpcomingEntry;
  day: string;
  currency: string;
}) => {
  return (
    <li className="w-37 shrink-0 snap-start">
      <Link
        to="/recurring"
        viewTransition
        className="group tile flex h-full flex-col gap-3 p-2 pb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span
          aria-hidden="true"
          className="object-tile flex h-24 items-center justify-center rounded-[1.125rem]"
        >
          <CategoryIcon
            icon={getCategoryIconOrNull(entry.item)}
            className="object-press size-14 drop-shadow-[0_8px_10px_hsl(0_0%_0%/0.14)]"
          />
        </span>
        <span className="flex min-w-0 flex-col gap-1 px-2">
          <span className="text-xs font-semibold text-muted-foreground">
            {day}
          </span>
          <span className="truncate text-[0.9375rem] font-semibold leading-tight">
            {entry.item.description}
          </span>
          <span className="text-[0.9375rem] tabular-nums text-secondary-foreground">
            {formatCurrency(entry.item.amount, currency)}
          </span>
        </span>
      </Link>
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
