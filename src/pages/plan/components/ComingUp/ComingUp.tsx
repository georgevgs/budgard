import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { PlanLedger } from '@/constants/budgetPlan';
import { cn, formatShortCurrency } from '@/constants/utils';
import { PlanTimeline } from '@/pages/plan/components/PlanTimeline';
import { useMoneyTimeline } from '@/pages/plan/hooks/useMoneyTimeline';
import { format as formatDate } from 'date-fns';
import type {
  MoneyTimelineEntry,
  TimelineRange,
} from '@/pages/plan/utils/moneyTimeline';

type ComingUpProps = {
  ledger: PlanLedger;
  now: Date;
};

const SHORT_COUNT = 3;

// The next few payments. The rolling window, so the last days of a month still
// show what opens the next one.
const ComingUp = ({ ledger, now }: ComingUpProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const [isOpen, setOpen] = useState(false);
  const [range, setRange] = useState<TimelineRange>('days');
  const transactions = useMemo(
    () => [...ledger.expenses, ...ledger.incomes],
    [ledger.expenses, ledger.incomes],
  );
  const { timeline, hasSchedules } = useMoneyTimeline({
    recurringExpenses: ledger.recurringExpenses,
    recurringIncomes: ledger.recurringIncomes,
    transactions,
    range,
    now,
  });

  if (isOpen) {
    return (
      <PlanTimeline
        timeline={timeline}
        hasSchedules={hasSchedules}
        currency={defaultCurrency}
        onRangeChange={setRange}
      />
    );
  } else if (0 < timeline.count) {
    return (
      <section className="mt-7">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 className="type-heading">{t('plan.timeline.title')}</h2>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex min-h-11 items-center rounded-full text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('fullPlan.seeAll')}
          </button>
        </div>
        <ul className="surface-card-flush mt-1.5 py-1.5">
          {timeline.items.slice(0, SHORT_COUNT).map((entry) => (
            <ComingUpRow
              key={entry.id}
              entry={entry}
              currency={defaultCurrency}
            />
          ))}
        </ul>
      </section>
    );
  } else {
    return null;
  }
};

export default ComingUp;

const ComingUpRow = ({
  entry,
  currency,
}: {
  entry: MoneyTimelineEntry;
  currency: string;
}) => {
  const dateLocale = useDateLocale();
  const tone = toneOf(entry.kind);

  return (
    <li className="flex flex-wrap items-baseline gap-x-3 px-4 py-2.5 text-[0.9375rem]">
      <span className="min-w-16 shrink-0 text-sm text-muted-foreground">
        {formatDate(entry.date, 'EEE d', { locale: dateLocale })}
      </span>
      <span className="min-w-0 flex-[1_1_6rem] font-semibold">
        {entry.item.description}
      </span>
      <span
        className={cn(
          'ml-auto shrink-0 font-[650] tabular-nums',
          tone.className,
        )}
      >
        {tone.sign}
        {formatShortCurrency(entry.item.amount, currency)}
      </span>
    </li>
  );
};

const toneOf = (
  kind: MoneyTimelineEntry['kind'],
): { sign: string; className: string } => {
  if ('income' === kind) {
    return { sign: '+', className: 'text-income-ink' };
  } else {
    return { sign: '', className: 'text-foreground' };
  }
};
