import { useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { Button } from '@/common/ui/button';

type CaptchaCheckProps = {
  turnstileRef: RefObject<TurnstileInstance | null>;
  onTokenChange: (token: string | null) => void;
};

const CaptchaCheck = ({ turnstileRef, onTokenChange }: CaptchaCheckProps) => {
  const [hasFailed, setHasFailed] = useState(false);

  const handleSuccess = (token: string) => {
    setHasFailed(false);
    onTokenChange(token);
  };

  const handleError = () => {
    setHasFailed(true);
    onTokenChange(null);
  };

  const handleRetry = () => {
    setHasFailed(false);
    if (null !== turnstileRef.current) {
      turnstileRef.current.reset();
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex w-full justify-center">
        <Turnstile
          ref={turnstileRef}
          siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
          onSuccess={handleSuccess}
          onError={handleError}
          onExpire={() => onTokenChange(null)}
          // Most checks pass without a tap, so the widget only shows when one
          // is needed.
          options={{
            theme: 'auto',
            size: 'flexible',
            appearance: 'interaction-only',
          }}
        />
      </div>
      <CaptchaFailure isVisible={hasFailed} onRetry={handleRetry} />
    </div>
  );
};

export default CaptchaCheck;

const CaptchaFailure = ({
  isVisible,
  onRetry,
}: {
  isVisible: boolean;
  onRetry: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div role="alert" className="space-y-2 text-center">
        <p className="text-sm text-muted-foreground">
          {t('auth.captchaFailed')}
        </p>
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          {t('common.tryAgain')}
        </Button>
      </div>
    );
  } else {
    return null;
  }
};
