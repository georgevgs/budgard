import { useTranslation } from 'react-i18next';
import { TransactionsSkeletonBody } from '@/common/components/common/TransactionsSkeletonBody';
import LoadingScreen from '@/common/ui/loading-screen';

// Mirrors the structure of the screen it is about to become so the transition
// from skeleton → real content feels seamless rather than jarring. Today, Plan,
// Activity and the transaction detail all reuse it, they share a layout.
export const TransactionsLoading = () => {
  const { t } = useTranslation();

  return (
    <LoadingScreen
      label={t('common.loadingSection', {
        section: t('navigation.expenses'),
      })}
      className="flex flex-col min-h-[calc(100dvh-env(safe-area-inset-top)-var(--dock-inset))]"
    >
      <TransactionsSkeletonBody />
    </LoadingScreen>
  );
};
