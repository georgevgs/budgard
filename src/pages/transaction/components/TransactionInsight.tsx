import { useTranslation } from 'react-i18next';
import { format, parseISO } from 'date-fns';
import { Link } from 'react-router-dom';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { formatCurrency } from '@/constants/utils';
import type { Expense } from '@/types/Expense';

type TransactionInsightProps = {
  description: string;
  monthTotal: number;
  monthCount: number;
  yearTotal: number;
  yearCount: number;
  similar: Expense[];
  currency: string;
};

// The part of the screen a list row cannot give you: how often this repeats
// and what it comes to. One coffee is a number; twelve coffees is a habit.
export const TransactionInsight = (props: TransactionInsightProps) => {
  const { t } = useTranslation();

  // A single occurrence is not a pattern, and saying "1 time, €4" under a €4
  // transaction is just the same number twice.
  if (2 <= props.yearCount) {
    return (
      <section className="surface-card p-4" aria-labelledby="tx-insight-title">
        <h2 id="tx-insight-title" className="tile-label">
          {t('transaction.insight.title')}
        </h2>
        <p className="mt-2 type-heading">
          {t('transaction.insight.yearSummary', {
            count: props.yearCount,
            amount: formatCurrency(props.yearTotal, props.currency),
          })}
        </p>
        <MonthLine
          isVisible={2 <= props.monthCount}
          count={props.monthCount}
          amount={formatCurrency(props.monthTotal, props.currency)}
          name={props.description}
        />
        <SimilarList
          isVisible={0 < props.similar.length}
          similar={props.similar}
          currency={props.currency}
        />
        <Link
          to={`/activity?search=${encodeURIComponent(props.description)}`}
          viewTransition
          className="mt-1 inline-flex min-h-11 items-center rounded-full text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('transaction.insight.seeAll')}
        </Link>
      </section>
    );
  } else {
    return null;
  }
};

const SimilarList = ({
  isVisible,
  similar,
  currency,
}: {
  isVisible: boolean;
  similar: Expense[];
  currency: string;
}) => {
  if (isVisible) {
    return (
      <ul className="mt-3 divide-y divide-border/30 border-t border-border/30">
        {similar.map((row) => (
          <li key={row.id}>
            <Link
              to={`/t/${row.id}`}
              viewTransition
              className="flex items-center justify-between gap-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
            >
              <SimilarDate date={row.date} />
              <span className="shrink-0 font-semibold tabular-nums">
                {formatCurrency(row.amount, currency)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  } else {
    return null;
  }
};

const SimilarDate = ({ date }: { date: string }) => {
  const dateLocale = useDateLocale();

  return (
    <span className="text-muted-foreground">
      {format(parseISO(date), 'd MMM yyyy', { locale: dateLocale })}
    </span>
  );
};

const MonthLine = ({
  isVisible,
  count,
  amount,
  name,
}: {
  isVisible: boolean;
  count: number;
  amount: string;
  name: string;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <p className="mt-1 text-sm text-muted-foreground">
        {t('transaction.insight.summary', { count, amount, name })}
      </p>
    );
  } else {
    return null;
  }
};
