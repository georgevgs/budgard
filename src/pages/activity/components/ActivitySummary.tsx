import { useTranslation } from 'react-i18next';
import { cn } from '@/constants/utils';
import { splitAmount } from '@/constants/splitAmount';

type ActivitySummaryProps = {
  expenseTotal: number;
  incomeTotal: number;
  currency: string;
};

// What went out and what came in over the period, as two figures on the
// page rather than a card: the month row above them already says which
// period, and the feed below says what made them up.
export const ActivitySummary = ({
  expenseTotal,
  incomeTotal,
  currency,
}: ActivitySummaryProps) => {
  const { t } = useTranslation();

  return (
    <section
      aria-label={t('activity.periodTotals')}
      className="grid grid-cols-2 gap-3"
    >
      <SummaryFigure
        label={t('activity.spent')}
        amount={expenseTotal}
        currency={currency}
        tone="text-foreground"
      />
      <SummaryFigure
        label={t('activity.received')}
        amount={incomeTotal}
        currency={currency}
        tone="text-income-ink"
      />
    </section>
  );
};

const SummaryFigure = ({
  label,
  amount,
  currency,
  tone,
}: {
  label: string;
  amount: number;
  currency: string;
  tone: string;
}) => {
  const { whole, fraction } = splitAmount(amount, currency);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[0.8125rem] font-medium text-muted-foreground">
        {label}
      </span>
      <span className={cn('type-figure text-[1.75rem] leading-[1.1]', tone)}>
        {whole}
        <span className="type-fraction">{fraction}</span>
      </span>
    </div>
  );
};
