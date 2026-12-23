import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { FROM_TOP } from '@/common/components/routing/hooks/useRouteScrollRestoration';
import { usePlanReviewOps } from '@/common/hooks/dataOps/usePlanReviewOps';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import { useProGate } from '@/common/hooks/useProGate';
import IncomeStep from '@/pages/plan/components/IncomeStep/IncomeStep';
import PlanBills from '@/pages/plan/components/PlanBills/PlanBills';
import PlanSteps from '@/pages/plan/components/PlanSteps/PlanSteps';
import ReviewSavings from '@/pages/plan/components/ReviewSavings/ReviewSavings';
import { usePlanReview } from '@/pages/plan/hooks/usePlanReview';
import { isUnchanged } from '@/pages/plan/utils/planReview';

type ReviewPlanProps = { active: ActivePlan; now: Date };

// The setup's questions about a plan that exists. The plan is not written
// before the last button.
const ReviewPlan = ({ active, now }: ReviewPlanProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { handlePlanReview } = usePlanReviewOps();
  const { allow } = useProGate();
  const { currency } = active.ledger.plan;
  const format = usePlanFormat(currency);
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

  return (
    <PlanSteps
      month={review.month}
      format={format}
      income={
        <IncomeStep
          isMissing={false}
          typed=""
          incomes={active.month.incomes}
          total={review.income}
          currency={currency}
          format={format}
          onType={() => undefined}
        />
      }
      bills={
        <PlanBills
          active={active}
          left={review.leftAfterBills}
          format={format}
        />
      }
      savings={
        <ReviewSavings
          review={review}
          currency={currency}
          format={format}
          onChange={(id, value) => setTyped({ ...typed, [id]: value })}
        />
      }
      savingsNote={t('fullPlan.review.savingsNote')}
      resultNote={t('fullPlan.review.resultNote')}
      isIncomeEmpty={0 === review.income}
      isSavingsValid={review.isSavingsValid}
      isBusy={false}
      leave={{
        label: t('fullPlan.review.leave'),
        isDisabled: false,
        onSelect: leave,
      }}
      finish={{
        label: t('fullPlan.review.save'),
        isDisabled: false,
        onSelect: save,
      }}
    />
  );
};

export default ReviewPlan;
