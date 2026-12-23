import { Navigate } from 'react-router-dom';
import { useDataConfig, useExpensesData } from '@/common/contexts/DataContext';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { usePlanMonthOrNull } from '@/common/hooks/usePlanMonth';
import ReviewPlan from '@/pages/plan/components/ReviewPlan/ReviewPlan';

const ReviewPlanView = () => {
  const { isInitialized, isSecondaryLoaded } = useDataConfig();
  const now = useCurrentDate();
  const active = usePlanMonthOrNull(useExpensesData(), now);

  if (null !== active) {
    return (
      <div className="page-shell pb-10">
        <ReviewPlan active={active} now={now} />
      </div>
    );
  } else if (isInitialized && isSecondaryLoaded) {
    return <Navigate to="/plan" replace />;
  } else {
    return null;
  }
};

export default ReviewPlanView;
