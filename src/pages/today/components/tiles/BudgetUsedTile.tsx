import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/constants/utils';
import { BentoTile, TileLabel } from '@/common/components/bento';
import type { TranslateFunction } from '@/constants/translate';

type BudgetUsedTileProps = {
  /** Today's share of what is safe to spend. Null without a budget. */
  allowance: number | null;
  spentToday: number;
  currency: string;
  isWide: boolean;
};

type TodayReading = {
  labelKey: string;
  figure: number;
  caption: string;
  /** How much of today's allowance is left, 0 to 1, for the ring. */
  share: number;
};

// What is left for today, beside the slab's month. The slab now carries how
// much of the plan is gone, so this cell answers the smaller, more useful
// question: what can today still take. The tile id stays `budgetUsed`, it is
// stored in every saved Today layout.
export const BudgetUsedTile = ({
  allowance,
  spentToday,
  currency,
  isWide,
}: BudgetUsedTileProps) => {
  const { t } = useTranslation();
  const reading = readToday(allowance, spentToday, currency, t);

  return (
    <BentoTile
      isWide={isWide}
      to="/plan"
      ariaLabel={describeAria(reading, allowance, currency, t)}
      className="flex flex-col p-4.5"
    >
      <div className="flex items-start justify-between gap-2">
        <TileLabel>{t(reading.labelKey)}</TileLabel>
        <AllowanceRing share={reading.share} />
      </div>
      <p className="mt-3.5 type-figure">
        {formatCurrency(reading.figure, currency)}
      </p>
      <p className="mt-1.5 text-[0.8125rem] leading-snug text-muted-foreground">
        {reading.caption}
      </p>
    </BentoTile>
  );
};

const RING_RADIUS = 14;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

// A small ink ring, never the accent: orange is the slab's, and a ring that
// empties through the day is a reading, not an action.
const AllowanceRing = ({ share }: { share: number }) => {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" className="size-6 shrink-0">
      <circle
        cx="18"
        cy="18"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="5"
        className="stroke-muted"
      />
      <circle
        cx="18"
        cy="18"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        className="stroke-foreground"
        strokeDasharray={`${share * RING_LENGTH} ${RING_LENGTH}`}
        transform="rotate(-90 18 18)"
      />
    </svg>
  );
};

// Without a budget there is nothing to be under, so the tile states what
// today has cost. With the month already past its budget the allowance is
// gone, and the tile says so rather than reading as no budget at all. Past
// the allowance it states the size of the overspend, in words, the same way
// the slab does.
const readToday = (
  allowance: number | null,
  spentToday: number,
  currency: string,
  t: TranslateFunction,
): TodayReading => {
  if (null === allowance) {
    return {
      labelKey: 'today.tiles.budgetUsed',
      figure: spentToday,
      caption: t('today.tile.spentToday'),
      share: 0,
    };
  } else if (allowance <= 0) {
    return {
      labelKey: 'today.tiles.budgetUsed',
      figure: 0,
      caption: t('today.tile.nothingLeft'),
      share: 0,
    };
  } else if (spentToday <= allowance) {
    return {
      labelKey: 'today.tiles.budgetUsed',
      figure: allowance - spentToday,
      caption: t('today.tile.ofDaily', {
        amount: formatCurrency(allowance, currency),
      }),
      share: (allowance - spentToday) / allowance,
    };
  } else {
    return {
      labelKey: 'today.tiles.overToday',
      figure: spentToday - allowance,
      caption: t('today.tile.overDaily', {
        amount: formatCurrency(allowance, currency),
      }),
      share: 0,
    };
  }
};

const describeAria = (
  reading: TodayReading,
  allowance: number | null,
  currency: string,
  t: TranslateFunction,
): string =>
  `${t(reading.labelKey)}: ${formatCurrency(reading.figure, currency)}, ${describeAllowance(reading, allowance, currency, t)}`;

const describeAllowance = (
  reading: TodayReading,
  allowance: number | null,
  currency: string,
  t: TranslateFunction,
): string => {
  if (null === allowance || allowance <= 0) {
    return reading.caption;
  } else {
    return t('today.tile.dailyAllowanceAria', {
      amount: formatCurrency(allowance, currency),
    });
  }
};
