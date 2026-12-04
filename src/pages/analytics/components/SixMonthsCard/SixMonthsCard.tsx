import { useTranslation } from 'react-i18next';
import { CartesianChart } from '@/common/components/charts/CartesianChart';
import { formatCurrency } from '@/constants/utils';

type SixMonthsCardProps = {
  /** Rolling months, oldest first. The last six are charted. */
  months: { month: string; amount: number }[];
  currency: string;
};

const WINDOW = 6;

// The last six months as quiet grey columns, with this month picked out in
// orange and its figure in an ink bubble above it. Orange is selection here,
// never a verdict, and the dashed line is the average of the six.
const SixMonthsCard = ({ months, currency }: SixMonthsCardProps) => {
  const { t } = useTranslation();
  const recent = months.slice(-WINDOW);
  const current = recent[recent.length - 1];
  const average =
    recent.reduce((total, month) => total + month.amount, 0) / recent.length;
  const averageLabel = t('analytics.sixMonths.average', {
    amount: formatCurrency(average, currency),
  });

  return (
    <section
      aria-labelledby="six-months-title"
      className="surface-card mt-8 px-5 pt-5 pb-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="six-months-title" className="text-[0.9375rem] font-[650]">
          {t('analytics.sixMonths.title')}
        </h2>
        <span className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
          <span
            aria-hidden="true"
            className="w-3.5 border-t-[1.5px] border-dashed border-muted-foreground"
          />
          {averageLabel}
        </span>
      </div>
      <CartesianChart
        data={recent}
        xKey="month"
        series={[
          {
            kind: 'bar',
            key: 'amount',
            label: t('analytics.sixMonths.title'),
            color: '--muted',
          },
        ]}
        height={200}
        reference={{ value: average, color: '--muted-foreground' }}
        highlight={{
          index: recent.length - 1,
          color: '--primary',
          label: formatCurrency(current.amount, currency),
        }}
        formatY={(value) => formatCurrency(value, currency)}
        ariaLabel={t('analytics.sixMonths.aria', {
          month: current.month,
          amount: formatCurrency(current.amount, currency),
          average: formatCurrency(average, currency),
        })}
        className="mt-6"
      />
    </section>
  );
};

export default SixMonthsCard;
