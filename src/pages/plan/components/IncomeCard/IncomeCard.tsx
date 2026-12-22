import type { ReactNode } from 'react';
import { format as formatDate } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { Button } from '@/common/ui/button';
import type { PlanMonth } from '@/constants/budgetPlan';
import { parseIsoDate } from '@/constants/dates';
import { cn } from '@/constants/utils';
import IncomeBar from '@/pages/plan/components/IncomeBar/IncomeBar';
import { listParts, PART_FILLS } from '@/pages/plan/utils/incomeParts';
import type { NextStep, PlanGroup } from '@/pages/plan/utils/planGroups';
import type { PlanAllocation } from '@/types/BudgetPlan';

type IncomeCardProps = {
  month: PlanMonth;
  groups: PlanGroup[];
  step: NextStep;
  format: PlanFormat;
  onLower: (allocation: PlanAllocation) => void;
  onPlanRest: () => void;
};

// The plan's answer: the whole income as one bar, and what of it is still
// free. Over the income it shows the size of the gap and says so in words.
const IncomeCard = ({
  month,
  groups,
  step,
  format,
  onLower,
  onPlanRest,
}: IncomeCardProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const parts = listParts(groups);

  return (
    <section className="surface-card mt-6 rounded-[2rem] p-6">
      <div className="flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground">
        <p className="font-semibold">
          {t(`fullPlan.lead.${stateOf(month.unallocated)}`)}
        </p>
        <p>
          {formatDate(parseIsoDate(month.month), 'LLLL', {
            locale: dateLocale,
          })}
        </p>
      </div>
      <p
        aria-live="polite"
        className="mt-2 type-figure-xl text-[length:min(2.75rem,12vw)] whitespace-nowrap"
      >
        {format(Math.abs(month.unallocated))}
      </p>
      <div className="mt-5">
        <IncomeBar groups={groups} free={month.unallocated} />
      </div>
      <dl className="mt-3.5 flex flex-wrap gap-x-4 gap-y-3">
        {parts.map((part) => (
          <div key={part.id} className="flex flex-[1_1_5rem] flex-col">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 shrink-0 rounded-[30%]',
                  PART_FILLS[part.id],
                )}
              />
              {t(`fullPlan.groups.${part.id}.name`)}
            </dt>
            <dd className="font-[650] tabular-nums">{format(part.planned)}</dd>
          </div>
        ))}
      </dl>
      <NextStepAction
        step={step}
        format={format}
        onLower={onLower}
        onPlanRest={onPlanRest}
      />
    </section>
  );
};

export default IncomeCard;

const ACTION =
  'h-auto min-h-13 w-full rounded-[1.625rem] py-2 text-center text-base font-[650] whitespace-normal';

const NextStepAction = ({
  step,
  format,
  onLower,
  onPlanRest,
}: Pick<IncomeCardProps, 'step' | 'format' | 'onLower' | 'onPlanRest'>) => {
  const { t } = useTranslation();

  if ('addIncome' === step.kind) {
    return (
      <StepBlock note={t('fullPlan.next.addIncomeNote')}>
        <Button asChild className={ACTION}>
          <Link to="/recurring?mode=income" viewTransition>
            {t('fullPlan.payday.addIncome')}
          </Link>
        </Button>
      </StepBlock>
    );
  } else if ('lower' === step.kind) {
    const { allocation } = step.item;

    return (
      <StepBlock note={t('fullPlan.next.lowerNote', { name: allocation.name })}>
        <Button
          type="button"
          className={ACTION}
          onClick={() => onLower(allocation)}
        >
          {t('fullPlan.next.lower', { name: allocation.name })}
        </Button>
      </StepBlock>
    );
  } else if ('payday' === step.kind) {
    return (
      <StepBlock note={paydayNote(step.toMove, format, t)}>
        <Button asChild className={ACTION}>
          <Link to="/plan/payday" viewTransition>
            {t('fullPlan.next.payday')}
          </Link>
        </Button>
      </StepBlock>
    );
  } else if ('planRest' === step.kind) {
    return (
      <Button
        type="button"
        variant="secondary"
        className={cn(ACTION, 'mt-5')}
        onClick={onPlanRest}
      >
        {t('fullPlan.next.planRest')}
      </Button>
    );
  } else {
    return null;
  }
};

const StepBlock = ({
  note,
  children,
}: {
  note: string;
  children: ReactNode;
}) => {
  return (
    <div className="mt-5">
      {children}
      <p className="mt-2.5 text-center text-[0.8125rem] text-muted-foreground">
        {note}
      </p>
    </div>
  );
};

const paydayNote = (
  toMove: number,
  format: PlanFormat,
  t: ReturnType<typeof useTranslation>['t'],
): string => {
  if (0 < toMove) {
    return t('fullPlan.next.toMove', { amount: format(toMove) });
  } else {
    return t('fullPlan.next.confirmIncome');
  }
};

const stateOf = (unallocated: number): 'free' | 'over' | 'done' => {
  if (0 < unallocated) {
    return 'free';
  } else if (0 > unallocated) {
    return 'over';
  } else {
    return 'done';
  }
};
