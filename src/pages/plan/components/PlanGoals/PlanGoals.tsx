import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import { useAllGoalProgress } from '@/common/hooks/useGoalProgress';
import { useGoalsData } from '@/common/contexts/DataContext';
import { formatCurrency } from '@/constants/utils';
import type { Goal } from '@/types/Goal';
import type { GoalProgress } from '@/common/hooks/useGoalProgress';

// The open goals as a row of cards that runs off the right edge, each with
// how far it has come in green, the colour of money kept. Nothing to show
// gives the space back: Goals is still one tap away in the tools below.
const PlanGoals = () => {
  const { t } = useTranslation();
  const goals = useGoalsData();
  const progress = useAllGoalProgress();
  const openGoals = goals.filter((goal) => false === goal.is_completed);

  if (0 < openGoals.length) {
    return (
      <section className="mt-8" aria-labelledby="plan-goals-title">
        <div className="mb-3.5 flex items-baseline justify-between gap-3">
          <h2 id="plan-goals-title" className="type-heading">
            {t('plan.goals.title')}
          </h2>
          <Link
            to="/goals"
            viewTransition
            className="rounded-full text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('plan.goals.seeAll')}
          </Link>
        </div>
        <ul className="scrollbar-none -mx-5 -my-4 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 py-4">
          {openGoals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} progress={progress[goal.id]} />
          ))}
        </ul>
      </section>
    );
  } else {
    return null;
  }
};

export default PlanGoals;

const GoalCard = ({
  goal,
  progress,
}: {
  goal: Goal;
  progress: GoalProgress | undefined;
}) => {
  const { t } = useTranslation();
  const current = readCurrent(progress);
  const percent = Math.round(readShare(progress) * 100);

  return (
    <li className="w-41 shrink-0 snap-start">
      <Link
        to="/goals"
        viewTransition
        className="group tile flex h-full flex-col p-4.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Emoji3D
          emoji={goal.icon}
          className="object-press size-11 drop-shadow-[0_6px_8px_hsl(0_0%_0%/0.12)]"
        />
        <span className="mt-4 truncate text-[0.9375rem] font-semibold">
          {goal.name}
        </span>
        <span className="mt-1 truncate text-[0.8125rem] text-muted-foreground">
          {t('plan.goals.progress', {
            current: formatCurrency(current, goal.currency),
            target: formatCurrency(goal.target_amount, goal.currency),
          })}
        </span>
        <span className="mt-3.5 flex items-center gap-2">
          <span
            role="img"
            aria-label={t('plan.goals.progressAria', {
              percent,
              name: goal.name,
            })}
            className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
          >
            <span
              className="absolute inset-y-0 left-0 rounded-full bg-income"
              style={{ width: `${percent}%` }}
            />
          </span>
          <span aria-hidden="true" className="text-xs font-[650]">
            {percent}%
          </span>
        </span>
      </Link>
    </li>
  );
};

const readCurrent = (progress: GoalProgress | undefined): number => {
  if (undefined === progress) {
    return 0;
  } else {
    return progress.current;
  }
};

const readShare = (progress: GoalProgress | undefined): number => {
  if (undefined === progress) {
    return 0;
  } else {
    return progress.percent;
  }
};
