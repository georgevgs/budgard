import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranslateFunction } from '@/constants/translate';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/common/ui/dialog';
import { Skeleton } from '@/common/ui/skeleton';
import { useReceiptUrl } from '@/pages/activity/hooks/useReceiptUrl';

type ReceiptViewerProps = {
  receiptPath: string;
  open: boolean;
  onClose: () => void;
};

export const ReceiptViewer = ({
  receiptPath,
  open,
  onClose,
}: ReceiptViewerProps) => {
  const { t } = useTranslation();
  const {
    url,
    isLoading,
    hasError: hasUrlError,
  } = useReceiptUrl(receiptPath, open);
  const [hasImageFailed, setHasImageFailed] = useState(false);
  const hasError = hasUrlError || hasImageFailed;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="sm:max-w-[600px] p-0 gap-0"
        onOpenChange={(v) => !v && onClose()}
      >
        {/* Mobile drag handle */}
        <div
          className="flex justify-center pt-3 pb-2 sm:hidden"
          data-drag-handle
        >
          <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full" />
        </div>

        <div className="px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 sm:px-6 sm:pb-6 sm:pt-6">
          <DialogHeader className="px-10 sm:pl-0" data-draggable-area>
            <DialogTitle>{t('receipt.viewReceipt')}</DialogTitle>
            <DialogDescription className="sr-only">
              {t('receipt.receiptImage')}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-center min-h-[200px] mt-4">
            {renderLoadingState(isLoading, t)}
            {renderErrorState(hasError, t)}
            {renderReceiptImage(
              url,
              hasError,
              () => setHasImageFailed(true),
              t,
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
// An image arriving is content loading, not a system operation, so it gets a
// placeholder in the receipt's own shape rather than a spinner. Portrait
// aspect, because that is what a photographed till receipt looks like.
const renderLoadingState = (isLoading: boolean, t: TranslateFunction) => {
  if (!isLoading) {
    return null;
  }

  return (
    <>
      <span role="status" className="sr-only">
        {t('receipt.receiptImage')}
      </span>
      <Skeleton className="h-[320px] w-full max-w-[240px] rounded-xl" />
    </>
  );
};

const renderErrorState = (hasError: boolean, t: TranslateFunction) => {
  if (!hasError) {
    return null;
  }

  return (
    <p className="text-sm text-destructive-ink">{t('receipt.loadError')}</p>
  );
};

const renderReceiptImage = (
  url: string | null,
  hasError: boolean,
  onError: () => void,
  t: TranslateFunction,
) => {
  if (!url || hasError) {
    return null;
  }

  return (
    <img
      src={url}
      alt={t('receipt.receiptImage')}
      className="max-h-[70dvh] w-full object-contain rounded"
      onError={onError}
    />
  );
};
