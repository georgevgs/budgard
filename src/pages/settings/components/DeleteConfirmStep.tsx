import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { TurnstileInstance } from '@marsidev/react-turnstile';
import CaptchaCheck from '@/common/components/common/CaptchaCheck/CaptchaCheck';
import type { TranslateFunction } from '@/constants/translate';
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/ui/alert-dialog';
import { Button } from '@/common/ui/button';
import { ALERT_BUTTON, ALERT_CANCEL } from '@/constants/sheetButton';

type DeleteConfirmStepProps = {
  email: string;
  turnstileRef: RefObject<TurnstileInstance | null>;
  turnstileToken: string | null;
  onTokenChange: (token: string | null) => void;
  error: string | null;
  isSending: boolean;
  onSendCode: () => void;
};

export const DeleteConfirmStep = ({
  email,
  turnstileRef,
  turnstileToken,
  onTokenChange,
  error,
  isSending,
  onSendCode,
}: DeleteConfirmStepProps) => {
  const { t } = useTranslation();

  return (
    <>
      <AlertDialogHeader data-draggable-area>
        <AlertDialogTitle>
          {t('settings.data.deleteAccountConfirmTitle')}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {t('settings.data.deleteAccountConfirmDescription')}
        </AlertDialogDescription>
      </AlertDialogHeader>

      <p className="text-sm text-muted-foreground">
        {t('settings.data.deleteAccountCodeNotice', { email })}
      </p>

      <CaptchaCheck turnstileRef={turnstileRef} onTokenChange={onTokenChange} />

      {renderError(error)}

      <AlertDialogFooter>
        <AlertDialogCancel className={ALERT_CANCEL}>
          {t('common.cancel')}
        </AlertDialogCancel>
        <Button
          variant="destructive"
          className={ALERT_BUTTON}
          onClick={onSendCode}
          disabled={isSending || !turnstileToken}
        >
          {resolveConfirmLabel(isSending, t)}
        </Button>
      </AlertDialogFooter>
    </>
  );
};

const resolveConfirmLabel = (
  isSending: boolean,
  t: TranslateFunction,
): string => {
  if (isSending) {
    return t('auth.sending');
  }

  return t('settings.data.deleteAccountConfirmButton');
};

const renderError = (error: string | null) => {
  if (!error) {
    return null;
  }

  return (
    <p className="text-sm text-destructive-ink text-center" role="alert">
      {error}
    </p>
  );
};
