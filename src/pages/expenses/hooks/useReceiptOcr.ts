import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { trackProductEvent } from '@/common/api/productEventService';
import { useToast } from '@/common/hooks/useToast';
import {
  resolveOcrLanguages,
  runReceiptOcr,
  type OcrRunHandle,
} from '@/pages/expenses/utils/ocr';
import {
  parseReceiptText,
  type ParsedReceipt,
} from '@/pages/expenses/utils/receiptParse';

export type ReceiptOcrStatus = 'idle' | 'loading' | 'success' | 'error';

export type ReceiptOcrResult =
  | { status: 'success'; parsed: ParsedReceipt }
  | { status: 'idle' }
  | { status: 'error' };

export const useReceiptOcr = () => {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const [status, setStatus] = useState<ReceiptOcrStatus>('idle');
  const [progress, setProgress] = useState(0);
  const handleRef = useRef<OcrRunHandle | null>(null);

  useEffect(() => {
    return () => {
      const handle = handleRef.current;
      if (null !== handle) {
        void handle.cancel();
      }
    };
  }, []);

  const cancel = useCallback(() => {
    const handle = handleRef.current;
    handleRef.current = null;
    if (null !== handle) {
      void handle.cancel();
      setStatus('idle');
      setProgress(0);
    }
  }, []);

  const scan = async (file: File): Promise<ReceiptOcrResult> => {
    cancel();
    const handle = runReceiptOcr(
      file,
      resolveOcrLanguages(i18n.language),
      (percent) => setProgress(percent),
    );
    handleRef.current = handle;
    setStatus('loading');
    setProgress(0);

    const result = await settle(handle.promise);

    if (handle === handleRef.current) {
      handleRef.current = null;
      setStatus(result.status);
      setProgress(0);
      announceOutcome(result);

      return result;
    } else {
      return { status: 'idle' };
    }
  };

  const announceOutcome = (result: ReceiptOcrResult) => {
    if ('success' === result.status) {
      trackProductEvent({ name: 'receipt_scan_completed' });
    } else if ('error' === result.status) {
      toast({ variant: 'destructive', description: t('receipt.scanFailed') });
    }
  };

  const announceFilled = (count: number) => {
    if (0 === count) {
      toast({ description: t('receipt.scanNoData') });
    } else {
      toast({ description: t('receipt.scanSuccess', { count }) });
    }
  };

  return { status, progress, scan, cancel, announceFilled };
};

const settle = async (
  promise: Promise<string | null>,
): Promise<ReceiptOcrResult> => {
  try {
    const text = await promise;
    if (null === text) {
      return { status: 'idle' };
    } else {
      return { status: 'success', parsed: parseReceiptText(text) };
    }
  } catch {
    return { status: 'error' };
  }
};
