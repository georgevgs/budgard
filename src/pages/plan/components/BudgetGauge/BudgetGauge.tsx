import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/constants/utils';
import { splitAmount } from '@/constants/splitAmount';

type BudgetGaugeProps = {
  /** What is left of the month's budget. Below zero past the plan. */
  left: number;
  budget: number;
  currency: string;
};

// A half ring 116 wide at the radius, drawn from the left foot to the right
// one. `pathLength` makes the dash a plain share of 100.
const ARC = 'M 24 142 A 116 116 0 0 1 256 142';

// Plan's answer, as a half ring that fills in orange as the month is used up,
// with what is left set inside it. The figure is sized to the ring, so it
// never crosses the arc. The caption is plain text under the ring and grows
// with the user's text size. Orange because it is this screen's answer,
// the way the slab is Today's. Past the plan the ring is full and the words
// under the figure say so, never a second hue.
const BudgetGauge = ({ left, budget, currency }: BudgetGaugeProps) => {
  const { t } = useTranslation();
  const usedShare = toShare(budget - left, budget);
  const amount = formatCurrency(Math.abs(left), currency);
  const { whole, fraction } = splitAmount(Math.abs(left), currency);
  const total = formatCurrency(budget, currency);

  return (
    <div className="mx-auto mt-5 w-full max-w-70">
      <div className="@container relative aspect-[280/156]">
        <svg
          viewBox="0 0 280 156"
          role="img"
          aria-label={describeGauge(left, amount, total, t)}
          className="size-full"
        >
          <path
            d={ARC}
            fill="none"
            strokeWidth="18"
            strokeLinecap="round"
            className="stroke-muted"
          />
          <UsedArc share={usedShare} />
        </svg>
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-1 type-slab text-center text-[min(2.75rem,16cqw)]"
        >
          {whole}
          <span className="type-fraction">{fraction}</span>
        </span>
      </div>
      <p
        aria-hidden="true"
        className="mt-1 text-center text-sm text-muted-foreground"
      >
        {describeCaption(left, total, t)}
      </p>
    </div>
  );
};

export default BudgetGauge;

// A round cap on an empty dash still draws a dot, so nothing used draws
// nothing at all.
const UsedArc = ({ share }: { share: number }) => {
  if (0 < share) {
    return (
      <path
        d={ARC}
        fill="none"
        strokeWidth="18"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${share * 100} 100`}
        className="stroke-primary"
      />
    );
  } else {
    return null;
  }
};

const toShare = (used: number, budget: number): number =>
  Math.min(Math.max(used / budget, 0), 1);

const describeCaption = (
  left: number,
  total: string,
  t: ReturnType<typeof useTranslation>['t'],
): string => {
  if (0 <= left) {
    return t('plan.gauge.leftOf', { total });
  } else {
    return t('plan.gauge.overOf', { total });
  }
};

const describeGauge = (
  left: number,
  amount: string,
  total: string,
  t: ReturnType<typeof useTranslation>['t'],
): string => {
  if (0 <= left) {
    return t('plan.gauge.leftAria', { amount, total });
  } else {
    return t('plan.gauge.overAria', { amount, total });
  }
};
