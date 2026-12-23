import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { FROM_TOP } from '@/common/components/routing/hooks/useRouteScrollRestoration';
import { usePlanReviewOps } from '@/common/hooks/dataOps/usePlanReviewOps';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import { useProGate } from '@/common/hooks/useProGate';
import IncomeStep from '@/pages/plan/components/IncomeStep/IncomeStep';
import MonthSum, {
  type SumLine,
} from '@/pages/plan/components/MonthSum/MonthSum';
import PlanBills from '@/pages/plan/components/PlanBills/PlanBills';
import ReviewSavings from '@/pages/plan/components/ReviewSavings/ReviewSavings';
import StartStep from '@/pages/plan/components/StartStep/StartStep';
import { usePlanReview } from '@/pages/plan/hooks/usePlanReview';
import { isUnchanged } from '@/pages/plan/utils/planReview';

type ReviewPlanProps = { active: ActivePlan; now: Date };

type Step = SumLine | 'result';

// The setup's questions about a plan that exists. The plan is not written
// before the last button.
const ReviewPlan = ({ active, now }: ReviewPlanProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { handlePlanReview } = usePlanReviewOps();
  const { allow } = useProGate();
  const { currency } = active.ledger.plan;
  const format = usePlanFormat(currency);
  const [step, setStep] = useState<Step>('income');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const review = usePlanReview({ active, now, typed });

  const leave = () =>
    void navigate('/plan', {
      replace: true,
      viewTransition: true,
      state: FROM_TOP,
    });
  const save = () => {
    if (isUnchanged(review.change)) {
      leave();
    } else if (0 === review.change.created.length || allow('fullPlan')) {
      void handlePlanReview(review.change).catch(() => undefined);
      leave();
    }
  };
  const goTo = (label: string, target: Step, isDisabled = false) => ({
    label,
    isDisabled,
    onSelect: () => setStep(target),
  });

  if ('income' === step) {
    return (
      <StartStep
        key={step}
        number={1}
        title={t('fullPlan.start.incomeTitle')}
        note={t('fullPlan.start.incomeNote')}
        next={goTo(t('fullPlan.start.next'), 'bills', 0 === review.income)}
        back={{
          label: t('fullPlan.review.leave'),
          isDisabled: false,
          onSelect: leave,
        }}
      >
        <IncomeStep
          isMissing={false}
          typed=""
          incomes={active.month.incomes}
          total={review.income}
          currency={currency}
          format={format}
          onType={() => undefined}
        />
      </StartStep>
    );
  } else if ('bills' === step) {
    return (
      <StartStep
        key={step}
        number={2}
        title={t('fullPlan.start.billsTitle')}
        note={t('fullPlan.start.billsNote')}
        next={goTo(t('fullPlan.start.next'), 'savings')}
        back={goTo(t('common.back'), 'income')}
      >
        <PlanBills
          active={active}
          left={review.leftAfterBills}
          format={format}
        />
      </StartStep>
    );
  } else if ('savings' === step) {
    return (
      <StartStep
        key={step}
        number={3}
        title={t('fullPlan.start.savingsTitle')}
        note={t('fullPlan.review.savingsNote')}
        next={goTo(
          t('fullPlan.start.next'),
          'result',
          false === review.isSavingsValid,
        )}
        back={goTo(t('common.back'), 'bills')}
      >
        <ReviewSavings
          review={review}
          currency={currency}
          format={format}
          onChange={(id, value) => setTyped({ ...typed, [id]: value })}
        />
      </StartStep>
    );
  } else {
    return (
      <StartStep
        key={step}
        number={4}
        title={t('fullPlan.start.resultTitle')}
        note={t('fullPlan.review.resultNote')}
        next={{
          label: t('fullPlan.review.save'),
          isDisabled: false,
          onSelect: save,
        }}
        back={goTo(t('common.back'), 'savings')}
      >
        <MonthSum month={review.month} format={format} onEdit={setStep} />
      </StartStep>
    );
  }
};

export default ReviewPlan;
