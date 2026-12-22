import { useTranslation } from 'react-i18next';
import ProgressTrack from '@/common/components/common/ProgressTrack/ProgressTrack';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import type { PlanMonth } from '@/constants/budgetPlan';

type UnallocatedCardProps = {
  month: PlanMonth;
  format: PlanFormat;
};

// The plan's answer: how much of this month's income has no job yet. Over
// the income it shows the size of the gap and says so in the label.
const UnallocatedCard = ({ month, format }: UnallocatedCardProps) => {
  const { t } = useTranslation();
  const income = month.incomeReceived + month.incomeExpected;

  return (
    <section
      className="surface-card mt-6 rounded-[2rem] p-6"
      aria-live="polite"
    >
      <p className="text-sm font-semibold text-muted-foreground">
        {t(`fullPlan.unallocated.${stateOf(month.unallocated)}`)}
      </p>
      <p className="mt-2 type-figure-xl text-[length:min(2.75rem,12vw)] whitespace-nowrap">
        {format(Math.abs(month.unallocated))}
      </p>
      <div className="mt-5">
        <ProgressTrack
          share={month.allocated / Math.max(income, 1)}
          fillClassName="bg-primary"
        />
      </div>
      <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-3 text-sm">
        <Stat label={t('fullPlan.income.received')}>
          {format(month.incomeReceived)}
        </Stat>
        <Stat label={t('fullPlan.income.expected')}>
          {format(month.incomeExpected)}
        </Stat>
        <Stat label={t('fullPlan.assigned')}>{format(month.allocated)}</Stat>
      </dl>
    </section>
  );
};

export default UnallocatedCard;

const Stat = ({ label, children }: { label: string; children: string }) => {
  return (
    <div className="flex flex-[1_1_5rem] flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-[650] tabular-nums">{children}</dd>
    </div>
  );
};

const stateOf = (unallocated: number): 'left' | 'over' | 'done' => {
  if (0 < unallocated) {
    return 'left';
  } else if (0 > unallocated) {
    return 'over';
  } else {
    return 'done';
  }
};
