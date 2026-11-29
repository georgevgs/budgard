import { useTranslation } from 'react-i18next';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import { formatCurrency } from '@/constants/utils';
import type { TodayStatus } from '@/pages/today/hooks/useTodayGuidance';
import { BentoTile } from '@/common/components/bento';
import type { TranslateFunction } from '@/constants/translate';
import { trackProductEvent } from '@/common/api/productEventService';

type SafeToSpendTileProps = {
  status: TodayStatus;
  safeToSpend: number | null;
  spentThisMonth: number;
  /** What the plan has used so far, never below zero. */
  budgetSpent: number;
  monthlyBudget: number | null;
  /** How far through the month today is, 0 to 100. */
  timeProgress: number;
  /** What an ordinary day actually costs this person. Null until there is
   *  enough history to say. */
  typicalDay: number | null;
  daysRemaining: number;
  currency: string;
};

// The one number the screen exists to answer, on the one slab of colour on
// the screen. Under it, the plan as a bar with a tick where spending would be
// at an even pace, so "on track" can be checked at a glance rather than taken
// on trust. Every line of white on the orange is 16px / 650 or larger.
export const SafeToSpendTile = (props: SafeToSpendTileProps) => {
  const { t } = useTranslation();
  const { whole, fraction } = splitAmount(resolveAmount(props), props.currency);

  return (
    <BentoTile
      tone="slab"
      isWide
      to="/plan"
      ariaLabel={resolveAriaLabel(props, t)}
      onClick={() => trackProductEvent({ name: 'monthly_position_opened' })}
    >
      <Emoji3D
        emoji="💰"
        className="pointer-events-none absolute top-4.5 right-4.5 size-16 rotate-8 drop-shadow-[0_8px_14px_hsl(0_0%_0%/0.22)]"
      />
      <div className="flex flex-wrap items-center gap-2 pr-18">
        <SlabLabel
          text={resolveLabel(props, t)}
          isOverBudget={isOverBudget(props)}
        />
        <StatusChip
          status={props.status}
          isVisible={'tight' !== props.status}
        />
      </div>
      <p className="figure-rise mt-5 type-slab">
        {whole}
        <span className="type-fraction">{fraction}</span>
      </p>
      <SlabCaption {...props} />
      <PlanProgress
        isVisible={hasBudget(props.monthlyBudget)}
        spent={props.budgetSpent}
        budget={props.monthlyBudget}
        timeProgress={props.timeProgress}
        daysRemaining={props.daysRemaining}
        currency={props.currency}
      />
    </BentoTile>
  );
};

// Over budget the label is not describing the figure, it IS the reading, so
// it is drawn as a badge rather than as a caption.
const SlabLabel = ({
  text,
  isOverBudget,
}: {
  text: string;
  isOverBudget: boolean;
}) => {
  if (isOverBudget) {
    return <span className="tile-badge">{text}</span>;
  } else {
    return <span className="text-base leading-tight font-[650]">{text}</span>;
  }
};

// `tight` is reached only when safeToSpend is negative, the one state whose
// badge already says so, louder. The chip stands down then. The dot is the
// only colour on it: green for on track, gold for watch the pace.
const StatusChip = ({
  status,
  isVisible,
}: {
  status: TodayStatus;
  isVisible: boolean;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-foreground px-2.5 text-xs leading-none font-[650] text-background">
        <StatusDot status={status} />
        {t(`today.chip.${status}`)}
      </span>
    );
  } else {
    return null;
  }
};

const StatusDot = ({ status }: { status: TodayStatus }) => {
  if ('comfortable' === status) {
    return (
      <span aria-hidden="true" className="size-1.5 rounded-full bg-income" />
    );
  } else if ('watchful' === status) {
    return (
      <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />
    );
  } else {
    return null;
  }
};

// The caption is where the next step goes:
//   no budget  there is one thing to do, so say it
//   over plan  the month cannot be undone, but the days left are still
//              theirs, so quote what an ordinary one of them costs
//   otherwise  what the figure means, in words
const SlabCaption = (props: SafeToSpendTileProps) => {
  const { t } = useTranslation();

  if (null === props.safeToSpend) {
    return (
      <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-current/14 px-3.5 py-2 text-base leading-none font-[650]">
        {t('today.setBudget')}
        <ArrowRight className="size-4" />
      </p>
    );
  } else if (props.safeToSpend <= 0) {
    return <CaptionText text={describeRecovery(props, t)} />;
  } else {
    return <CaptionText text={t('today.tile.slabCaption')} />;
  }
};

const CaptionText = ({ text }: { text: string }) => {
  return <p className="mt-2.5 text-base leading-snug font-[650]">{text}</p>;
};

const describeRecovery = (
  props: SafeToSpendTileProps,
  t: TranslateFunction,
): string => {
  if (null === props.typicalDay || props.daysRemaining <= 0) {
    return t('today.overPlan');
  } else {
    return t('today.recovery', {
      amount: formatCurrency(props.typicalDay, props.currency),
      count: props.daysRemaining,
    });
  }
};

// The plan as a white bar on a faint white track, with an ink tick where an
// even pace would have it today. The words under it carry the same reading,
// and the tile's accessible name carries the figure, so the bar is hidden
// from assistive tech.
const PlanProgress = ({
  isVisible,
  spent,
  budget,
  timeProgress,
  daysRemaining,
  currency,
}: {
  isVisible: boolean;
  spent: number;
  budget: number | null;
  timeProgress: number;
  daysRemaining: number;
  currency: string;
}) => {
  const { t } = useTranslation();

  if (isVisible && null !== budget) {
    return (
      <div className="mt-6 flex flex-col gap-2.5">
        <div
          aria-hidden="true"
          className="relative h-2 rounded-full bg-primary-foreground/34"
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-primary-foreground"
            style={{ width: `${toPercent(spent / budget)}%` }}
          />
          <div
            data-testid="pace-tick"
            className="absolute -top-1 h-4 w-[3px] -translate-x-1/2 rounded-[2px] bg-foreground"
            style={{ left: `${toPercent(timeProgress / 100)}%` }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-x-3 text-base leading-tight font-[650]">
          <span>
            {t('today.tile.spentOfBudget', {
              spent: formatCurrency(spent, currency),
              budget: formatCurrency(budget, currency),
            })}
          </span>
          <span>{t('today.tile.daysLeft', { count: daysRemaining })}</span>
        </div>
      </div>
    );
  } else {
    return null;
  }
};

const toPercent = (share: number): number =>
  Math.min(Math.max(share, 0), 1) * 100;

const hasBudget = (budget: number | null): boolean =>
  null !== budget && 0 < budget;

// Without a budget there is no "safe to spend", but "what have I spent" is
// still a real answer, and it is the one figure that never needs setting up.
//
// Past the budget the figure is shown as the SIZE of the overspend rather than
// as a negative balance. A minus sign is the entire difference between "you
// have 200" and "you owe 200", and at slab size it is one glyph ahead of a
// number three characters wide, the easiest thing on the screen to miss. The
// label says which way round it is instead, in words.
const resolveAmount = (props: SafeToSpendTileProps): number => {
  if (props.safeToSpend === null) {
    return props.spentThisMonth;
  }

  return Math.abs(props.safeToSpend);
};

const isOverBudget = (props: SafeToSpendTileProps): boolean =>
  props.safeToSpend !== null && props.safeToSpend < 0;

const resolveLabel = (
  props: SafeToSpendTileProps,
  t: TranslateFunction,
): string => {
  if (props.safeToSpend === null) {
    return t('today.spentSoFar');
  }
  if (isOverBudget(props)) {
    return t('today.tiles.overBudget');
  }

  return t('today.tiles.safeToSpend');
};

const resolveAriaLabel = (
  props: SafeToSpendTileProps,
  t: TranslateFunction,
): string => {
  // The label replaces the tile's content for assistive tech, so it has to
  // carry the figure too.
  const amount = formatCurrency(resolveAmount(props), props.currency);
  if (props.safeToSpend === null) {
    return t('today.tile.noBudgetSlabAria', { amount });
  }

  return t('today.tile.slabAria', { label: resolveLabel(props, t), amount });
};

// The cents step back by size, never by opacity: white on the orange has no
// contrast to spare. Splitting on the last separator rather than formatting
// twice keeps every locale's grouping, currency position and decimal mark
// exactly as Intl produced them.
const splitAmount = (
  amount: number,
  currency: string,
): { whole: string; fraction: string } => {
  const text = formatCurrency(amount, currency);
  const match = /^(.*)([.,]\d{2})(\D*)$/.exec(text);
  if (!match) {
    return { whole: text, fraction: '' };
  }

  return { whole: match[1], fraction: `${match[2]}${match[3]}` };
};
