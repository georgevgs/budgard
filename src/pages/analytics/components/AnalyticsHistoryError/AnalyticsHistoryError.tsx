import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/common/components/common/PageHeader';
import RetryCard from '@/common/components/common/RetryCard/RetryCard';

const AnalyticsHistoryError = ({
  onRetry,
}: {
  onRetry: () => Promise<void>;
}) => {
  const { t } = useTranslation();

  return (
    <div className="page-shell">
      <PageHeader title={t('navigation.trends')} />
      <div className="mt-8">
        <RetryCard
          message={t('analytics.historyLoadFailed')}
          onRetry={onRetry}
        />
      </div>
    </div>
  );
};

export default AnalyticsHistoryError;
