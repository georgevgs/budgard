import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/common/ui/dialog';
import { Button } from '@/common/ui/button';
import { Skeleton } from '@/common/ui/skeleton';
import {
  useReceiptUrl,
  type ReceiptPreview,
} from '@/pages/activity/hooks/useReceiptUrl';

type ReceiptViewerProps = {
  receiptPath: string;
  open: boolean;
  onClose: () => void;
};

const ReceiptViewer = ({ receiptPath, open, onClose }: ReceiptViewerProps) => {
  const { t } = useTranslation();
  const { preview, onRetry, onImageError } = useReceiptUrl(receiptPath, open);

  const handleOpenChange = (isOpen: boolean) => {
    if (false === isOpen) {
      onClose();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-[600px] p-0 gap-0"
        onOpenChange={handleOpenChange}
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
            <ReceiptPreviewBody
              preview={preview}
              onRetry={onRetry}
              onImageError={onImageError}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ReceiptViewer;

const ReceiptPreviewBody = ({
  preview,
  onRetry,
  onImageError,
}: {
  preview: ReceiptPreview;
  onRetry: () => void;
  onImageError: () => void;
}) => {
  if ('LOADING' === preview.status) {
    return <ReceiptLoading />;
  } else if ('ERROR' === preview.status) {
    return <ReceiptError onRetry={onRetry} />;
  } else if ('SUCCESS' === preview.status) {
    return <ReceiptImage url={preview.url} onError={onImageError} />;
  } else {
    return null;
  }
};

// An image arriving is content loading, not a system operation, so it gets a
// placeholder in the receipt's own shape rather than a spinner. Portrait
// aspect, because that is what a photographed till receipt looks like.
const ReceiptLoading = () => {
  const { t } = useTranslation();

  return (
    <>
      <span role="status" className="sr-only">
        {t('receipt.receiptImage')}
      </span>
      <Skeleton className="h-[320px] w-full max-w-[240px] rounded-xl" />
    </>
  );
};

const ReceiptError = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-sm text-destructive-ink">{t('receipt.loadError')}</p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        {t('common.tryAgain')}
      </Button>
    </div>
  );
};

const ReceiptImage = ({
  url,
  onError,
}: {
  url: string;
  onError: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <img
      src={url}
      alt={t('receipt.receiptImage')}
      className="max-h-[70dvh] w-full object-contain rounded"
      onError={onError}
    />
  );
};
