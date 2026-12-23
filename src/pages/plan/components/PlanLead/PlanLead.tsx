import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { Button } from '@/common/ui/button';
import type { PlanMonth } from '@/constants/budgetPlan';
import type { TranslateFunction } from '@/constants/translate';
import MonthSum, {
  type SumLine,
} from '@/pages/plan/components/MonthSum/MonthSum';
import { PlanOverviewCard } from '@/pages/plan/components/PlanOverviewCard';
import type { NextStep } from '@/pages/plan/utils/planGroups';
import type { PlanAllocation } from '@/types/BudgetPlan';

type PlanLeadProps = {
  month: PlanMonth;
  step: NextStep;
  format: PlanFormat;
  onEdit: (line: SumLine) => void;
  onLower: (allocation: PlanAllocation) => void;
};

// The plan's answer, and the one thing to do about it when there is one.
const PlanLead = ({ month, step, format, onEdit, onLower }: PlanLeadProps) => {
  if ('addIncome' === step.kind) {
    return <IncomeMissing />;
  } else {
    return (
      <>
        <section className="surface-card mt-6 rounded-[2rem] p-6">
          <MonthSum month={month} format={format} onEdit={onEdit} />
          <LowerAction step={step} onLower={onLower} />
        </section>
        <PaydayLink step={step} format={format} />
      </>
    );
  }
};

export default PlanLead;

const ACTION =
  'mt-5 h-auto min-h-13 w-full rounded-[1.625rem] py-2 text-center text-base font-[650] whitespace-normal';

const IncomeMissing = () => {
  const { t } = useTranslation();

  return (
    <section className="surface-card mt-6 rounded-[2rem] p-6">
      <h2 className="type-heading">{t('fullPlan.next.addIncomeTitle')}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {t('fullPlan.next.addIncomeNote')}
      </p>
      <Button asChild className={ACTION}>
        <Link to="/recurring?mode=income" viewTransition>
          {t('fullPlan.payday.addIncome')}
        </Link>
      </Button>
    </section>
  );
};

const LowerAction = ({
  step,
  onLower,
}: Pick<PlanLeadProps, 'step' | 'onLower'>) => {
  const { t } = useTranslation();

  if ('lower' === step.kind) {
    const { allocation } = step.item;

    return (
      <Button
        type="button"
        className={ACTION}
        onClick={() => onLower(allocation)}
      >
        {t('fullPlan.next.lower', { name: allocation.name })}
      </Button>
    );
  } else {
    return null;
  }
};

const PaydayLink = ({
  step,
  format,
}: Pick<PlanLeadProps, 'step' | 'format'>) => {
  const { t } = useTranslation();

  if ('payday' === step.kind) {
    return (
      <div className="surface-card-flush mt-4">
        <PlanOverviewCard
          {...describePayday(step.toMove, format, t)}
          value={null}
          setupLabel=""
          path="/plan/payday"
          emoji="💶"
        />
      </div>
    );
  } else {
    return null;
  }
};

const describePayday = (
  toMove: number,
  format: PlanFormat,
  t: TranslateFunction,
): { title: string; description: string } => {
  if (0 < toMove) {
    return {
      title: t('fullPlan.next.toMove', { amount: format(toMove) }),
      description: t('fullPlan.next.toMoveNote'),
    };
  } else {
    return {
      title: t('fullPlan.next.confirmIncome'),
      description: t('fullPlan.next.confirmIncomeNote'),
    };
  }
};
