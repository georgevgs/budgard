import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { PageHeader } from '@/common/components/common/PageHeader';
import { useDataConfig, useExpensesData } from '@/common/contexts/DataContext';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { usePlanMonthOrNull } from '@/common/hooks/usePlanMonth';
import PaydayChecklist from '@/pages/plan/components/PaydayChecklist/PaydayChecklist';

const PaydayView = () => {
  const { t } = useTranslation();
  const { isInitialized, isSecondaryLoaded } = useDataConfig();
  const now = useCurrentDate();
  const active = usePlanMonthOrNull(useExpensesData(), now);

  if (null !== active) {
    return (
      <div className="page-shell pb-10">
        <PageHeader title={t('fullPlan.payday.title')} />
        <PaydayChecklist active={active} />
      </div>
    );
  } else if (isInitialized && isSecondaryLoaded) {
    return <Navigate to="/plan" replace />;
  } else {
    return null;
  }
};

export default PaydayView;
