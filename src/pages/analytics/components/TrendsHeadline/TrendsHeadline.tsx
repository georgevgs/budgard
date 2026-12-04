import { useTranslation } from 'react-i18next';
import TrendingDown from 'lucide-react/dist/esm/icons/trending-down';
import TrendingUp from 'lucide-react/dist/esm/icons/trending-up';
import { formatCurrency } from '@/constants/utils';
import { splitAmount } from '@/constants/splitAmount';
import type { MonthComparison } from '@/pages/analytics/hooks/useAnalyticsData';

type TrendsHeadlineProps = {
  comparison: MonthComparison;
  currency: string;
};

// Trends' answer, set on the page rather than in a card: what this month has
// cost so far, and how that sits against the same point last month.
const TrendsHeadline = ({ comparison, currency }: TrendsHeadlineProps) => {
  const { t } = useTranslation();
  const { whole, fraction } = splitAmount(comparison.thisMonthAmount, currency);

  return (
    <section
      aria-label={t('analytics.headline.spentIn', {
        month: comparison.thisMonthLabel,
      })}
      className="mt-8 flex flex-col items-start"
    >
      <span className="text-sm font-semibold text-muted-foreground">
        {t('analytics.headline.spentIn', { month: comparison.thisMonthLabel })}
      </span>
      <p className="mt-2.5 type-slab text-[3.75rem]">
        {whole}
        <span className="type-fraction text-muted-foreground">{fraction}</span>
      </p>
      <DeltaChip comparison={comparison} currency={currency} />
    </section>
  );
};

export default TrendsHeadline;

// Less than last month is the good news, so its arrow is the green of money
// kept. More is stated in ink, never red: it is a reading, not an alarm.
const DeltaChip = ({
  comparison,
  currency,
}: {
  comparison: MonthComparison;
  currency: string;
}) => {
  const { t } = useTranslation();
  const amount = formatCurrency(Math.abs(comparison.delta), currency);

  if (null === comparison.percentChange || 0 === comparison.delta) {
    return null;
  } else if (comparison.delta < 0) {
    return (
      <span className="panel-shadow mt-3.5 inline-flex min-h-7 items-center gap-1.5 rounded-[0.875rem] bg-tile px-3 py-1.5 text-[0.8125rem] leading-snug font-semibold">
        <TrendingDown
          aria-hidden="true"
          className="size-4 shrink-0 text-income-ink"
        />
        {t('analytics.headline.less', {
          amount,
          month: comparison.lastMonthLabel,
        })}
      </span>
    );
  } else {
    return (
      <span className="panel-shadow mt-3.5 inline-flex min-h-7 items-center gap-1.5 rounded-[0.875rem] bg-tile px-3 py-1.5 text-[0.8125rem] leading-snug font-semibold">
        <TrendingUp aria-hidden="true" className="size-4 shrink-0" />
        {t('analytics.headline.more', {
          amount,
          month: comparison.lastMonthLabel,
        })}
      </span>
    );
  }
};
