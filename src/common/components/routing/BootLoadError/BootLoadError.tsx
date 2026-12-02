import { useTranslation } from 'react-i18next';
import { SurfaceCard } from '@/common/components/common/SurfaceCard';
import { Button } from '@/common/ui/button';

const BootLoadError = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation();

  return (
    <div className="page-shell pt-8">
      <SurfaceCard role="alert" className="rounded-2xl px-5 py-6 text-center">
        <p className="type-heading">{t('common.bootLoadFailedTitle')}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          {t('common.bootLoadFailedBody')}
        </p>
        <Button
          type="button"
          variant="secondary"
          className="mt-4"
          onClick={onRetry}
        >
          {t('common.tryAgain')}
        </Button>
      </SurfaceCard>
    </div>
  );
};

export default BootLoadError;
