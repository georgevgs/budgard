import { format as formatDate } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { PageHeader } from '@/common/components/common/PageHeader';
import { FROM_TOP } from '@/common/components/routing/hooks/useRouteScrollRestoration';
import {
  useDataConfig,
  usePlanBooksOrNull,
} from '@/common/contexts/DataContext';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import StartPlan from '@/pages/plan/components/StartPlan/StartPlan';

// Leaves for Plan as soon as there is a plan, the one just started included.
const StartPlanView = () => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const { isInitialized, isSecondaryLoaded } = useDataConfig();
  const books = usePlanBooksOrNull();
  const now = useCurrentDate();

  if (null !== books) {
    return <Navigate to="/plan" replace state={FROM_TOP} />;
  } else if (isInitialized && isSecondaryLoaded) {
    return (
      <div className="page-shell pb-10">
        <PageHeader
          title={t('fullPlan.start.title', {
            month: formatDate(now, 'MMMM', { locale: dateLocale }),
          })}
        />
        <StartPlan now={now} />
      </div>
    );
  } else {
    return null;
  }
};

export default StartPlanView;
