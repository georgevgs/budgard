import { useEffect, useState } from 'react';
import { captureException } from '@/config/sentry';
import { downloadReceipt } from '@/common/api/receiptService';

export type ReceiptPreview =
  | { status: 'IDLE' }
  | { status: 'LOADING' }
  | { status: 'SUCCESS'; url: string }
  | { status: 'ERROR' };

export type UseReceiptUrlReturn = {
  preview: ReceiptPreview;
  onRetry: () => void;
  onImageError: () => void;
};

type SettledPreview = Extract<ReceiptPreview, { status: 'SUCCESS' | 'ERROR' }>;

type SettledReceipt = {
  receiptPath: string;
  attempt: number;
  preview: SettledPreview;
};

export const useReceiptUrl = (
  receiptPath: string,
  isEnabled: boolean,
): UseReceiptUrlReturn => {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<SettledReceipt | null>(null);

  useEffect(() => {
    const request: { isActive: boolean; url: string | null } = {
      isActive: true,
      url: null,
    };

    if (isEnabled) {
      downloadReceipt(receiptPath)
        .then((blob) => {
          if (request.isActive) {
            request.url = URL.createObjectURL(blob);
            setSettled({
              receiptPath,
              attempt,
              preview: { status: 'SUCCESS', url: request.url },
            });
          }
        })
        .catch((error) => {
          captureException(error, { tags: { operation: 'getReceiptUrl' } });
          if (request.isActive) {
            setSettled({ receiptPath, attempt, preview: { status: 'ERROR' } });
          }
        });
    }

    return () => {
      request.isActive = false;
      if (null !== request.url) {
        URL.revokeObjectURL(request.url);
      }
      setSettled(null);
    };
  }, [isEnabled, receiptPath, attempt]);

  return {
    preview: resolvePreview(isEnabled, settled, receiptPath, attempt),
    onRetry: () => setAttempt(attempt + 1),
    onImageError: () =>
      setSettled({ receiptPath, attempt, preview: { status: 'ERROR' } }),
  };
};

const resolvePreview = (
  isEnabled: boolean,
  settled: SettledReceipt | null,
  receiptPath: string,
  attempt: number,
): ReceiptPreview => {
  if (false === isEnabled) {
    return { status: 'IDLE' };
  } else if (
    null !== settled &&
    receiptPath === settled.receiptPath &&
    attempt === settled.attempt
  ) {
    return settled.preview;
  } else {
    return { status: 'LOADING' };
  }
};
