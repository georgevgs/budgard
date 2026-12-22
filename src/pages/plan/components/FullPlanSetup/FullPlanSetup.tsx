import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { usePlanBooksOrNull } from '@/common/contexts/DataContext';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import PlanActionRow from '@/pages/plan/components/PlanActionRow/PlanActionRow';

// Opens the preview of a first plan. Coming back to a plan that was switched
// off keeps it as it was.
const FullPlanSetup = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const books = usePlanBooksOrNull();
  const { handlePlanUpdate } = usePlanOps();

  const open = () => {
    if (null === books) {
      void navigate('/plan/start', { viewTransition: true });
    } else {
      void handlePlanUpdate({ is_enabled: true }).catch(() => undefined);
      window.scrollTo(0, 0);
    }
  };

  return (
    <PlanActionRow
      title={t('fullPlan.setup.title')}
      description={t('fullPlan.setup.description')}
      emoji="📊"
      isDisabled={false}
      onSelect={open}
    />
  );
};

export default FullPlanSetup;
