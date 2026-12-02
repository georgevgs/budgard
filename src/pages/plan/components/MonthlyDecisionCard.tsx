import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import { formatCurrency } from '@/constants/utils';
import type {
  MonthlyPosition,
  MonthlyPositionState,
} from '@/constants/monthlyPosition';
import BudgetGauge from '@/pages/plan/components/BudgetGauge/BudgetGauge';

type MonthlyDecisionCardProps = {
  decision: MonthlyPosition;
  monthlyBudget: number | null;
  currency: string;
  onOpenDetails: () => void;
  onShowCommitted: () => void;
};

// Plan's answer: a white card with the month as a half ring, what is left
// inside it, the three parts that made the figure in a grey well under it,
// and the one next step as a quiet button.
export const MonthlyDecisionCard = ({
  decision,
  monthlyBudget,
  currency,
  onOpenDetails,
  onShowCommitted,
}: MonthlyDecisionCardProps) => {
  const { t } = useTranslation();

  return (
    <section
      className="surface-card mt-6 rounded-[2rem] p-6"
      aria-label={t(`plan.decision.label.${decision.state}`)}
      aria-live="polite"
    >
      <p className="text-sm font-semibold text-muted-foreground">
        {resolveTitle(decision.state, t)}
      </p>
      <DecisionFigure
        available={decision.available}
        monthlyBudget={monthlyBudget}
        currency={currency}
      />
      <p className="mt-3 text-center text-sm leading-relaxed text-muted-foreground">
        {t(`plan.decision.body.${resolveBodyKey(decision)}`, {
          savings: formatCurrency(decision.savingsReserve, currency),
        })}
      </p>
      <StatWell
        isVisible={'noBudget' !== decision.state}
        decision={decision}
        currency={currency}
        onShowCommitted={onShowCommitted}
      />
      <DecisionAction state={decision.state} onOpenDetails={onOpenDetails} />
    </section>
  );
};

const resolveTitle = (
  state: MonthlyPositionState,
  t: ReturnType<typeof useTranslation>['t'],
): string => {
  if ('noBudget' === state) {
    return t('plan.decision.label.noBudget');
  } else {
    return t('plan.gauge.title');
  }
};

const resolveBodyKey = (decision: MonthlyPosition): string => {
  if ('ready' === decision.state && 0 === decision.committed) {
    return 'readyNothingDue';
  } else {
    return decision.state;
  }
};

const DecisionFigure = ({
  available,
  monthlyBudget,
  currency,
}: {
  available: number | null;
  monthlyBudget: number | null;
  currency: string;
}) => {
  const { t } = useTranslation();

  if (null !== available && null !== monthlyBudget && 0 < monthlyBudget) {
    return (
      <BudgetGauge
        left={available}
        budget={monthlyBudget}
        currency={currency}
      />
    );
  } else {
    return <p className="mt-3 type-figure-lg">{t('plan.decision.start')}</p>;
  }
};

// One grey step off the white card, like an object tile. Barbie's object
// tile is white, so the well takes the same rim the tiles do and the rim
// draws it there. Transparent in light and dark.
const StatWell = ({
  isVisible,
  decision,
  currency,
  onShowCommitted,
}: {
  isVisible: boolean;
  decision: MonthlyPosition;
  currency: string;
  onShowCommitted: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="mt-6 grid grid-cols-3 gap-2 rounded-[1.25rem] bg-[hsl(var(--object-tile))] py-4 shadow-[inset_0_0_0_1px_hsl(var(--tile-ring))]">
        <Stat label={t('plan.decision.spent')}>
          {formatCurrency(decision.spent, currency)}
        </Stat>
        <CommittedStat
          committed={decision.committed}
          currency={currency}
          onShowCommitted={onShowCommitted}
        />
        <Stat label={t('plan.decision.savings')}>
          {formatCurrency(decision.savingsReserve, currency)}
        </Stat>
      </div>
    );
  } else {
    return null;
  }
};

const Stat = ({ label, children }: { label: string; children: ReactNode }) => {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 px-1">
      <span className="max-w-full truncate text-base font-[650] tabular-nums">
        {children}
      </span>
      <span className="max-w-full truncate text-xs text-muted-foreground">
        {label}
      </span>
    </div>
  );
};

// The one cell of the three that leads somewhere. What is still due was a
// number with no list behind it, so it jumps to the timeline and switches it
// to the same window this figure is cut from.
const CommittedStat = ({
  committed,
  currency,
  onShowCommitted,
}: {
  committed: number;
  currency: string;
  onShowCommitted: () => void;
}) => {
  const { t } = useTranslation();

  if (0 < committed) {
    return (
      <CommittedLink
        committed={committed}
        currency={currency}
        onShowCommitted={onShowCommitted}
      />
    );
  } else {
    return (
      <Stat label={t('plan.decision.committed')}>
        {formatCurrency(committed, currency)}
      </Stat>
    );
  }
};

const CommittedLink = ({
  committed,
  currency,
  onShowCommitted,
}: {
  committed: number;
  currency: string;
  onShowCommitted: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <a
      href="#plan-timeline"
      onClick={onShowCommitted}
      aria-label={t('plan.decision.committedAction', {
        amount: formatCurrency(committed, currency),
      })}
      className="flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex max-w-full items-center gap-0.5 text-base font-[650] tabular-nums">
        <span className="truncate">{formatCurrency(committed, currency)}</span>
        <ChevronRight
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </span>
      <span className="max-w-full truncate text-xs text-muted-foreground">
        {t('plan.decision.committed')}
      </span>
    </a>
  );
};

const ACTION_CLASS_NAME =
  'mt-4 flex h-12 w-full items-center justify-center rounded-full bg-secondary px-4 text-[0.9375rem] font-[650] text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

// A grey button, not orange: the card is already the screen's answer, and
// adjusting the plan is a secondary step.
const DecisionAction = ({
  state,
  onOpenDetails,
}: {
  state: MonthlyPositionState;
  onOpenDetails: () => void;
}) => {
  const { t } = useTranslation();

  if ('shortfall' === state) {
    return (
      <Link to="/activity" viewTransition className={ACTION_CLASS_NAME}>
        {t('plan.decision.action.review')}
      </Link>
    );
  } else {
    return (
      <a
        href="#monthly-details"
        className={ACTION_CLASS_NAME}
        onClick={onOpenDetails}
      >
        {t(`plan.decision.action.${detailsActionKey(state)}`)}
      </a>
    );
  }
};

const detailsActionKey = (state: MonthlyPositionState): string => {
  if ('noBudget' === state) {
    return 'setBudget';
  } else if ('save' === state) {
    return 'save';
  } else {
    return 'adjust';
  }
};
