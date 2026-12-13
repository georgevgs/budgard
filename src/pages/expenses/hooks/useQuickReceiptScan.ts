import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useProGate } from '@/common/hooks/useProGate';
import { useToast } from '@/common/hooks/useToast';
import type { ReceiptOptions } from '@/common/hooks/dataOps/useExpenseOps';
import { useReceiptOcr } from '@/pages/expenses/hooks/useReceiptOcr';
import type { ParsedReceipt } from '@/pages/expenses/utils/receiptParse';
import {
  RECEIPT_ALLOWED_TYPES,
  RECEIPT_MAX_FILE_SIZE,
} from '@/constants/validations';
import type { TranslateFunction } from '@/constants/translate';

type Params = {
  isOpen: boolean;
  onPrefill: (parsed: ParsedReceipt) => number;
};

export const useQuickReceiptScan = ({ isOpen, onPrefill }: Params) => {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { allow } = useProGate();
  const ocr = useReceiptOcr();
  const { cancel } = ocr;
  const prefillRef = useRef(onPrefill);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (!isOpen) {
      setReceiptFile(null);
    }
  }

  // The OCR await outlives the render that started it, so the scan reads the
  // latest callback and sees what the user typed meanwhile.
  useEffect(() => {
    prefillRef.current = onPrefill;
  }, [onPrefill]);

  useEffect(() => {
    if (false === isOpen) {
      cancel();
    }
  }, [isOpen, cancel]);

  const openPicker = (input?: HTMLInputElement | null) => {
    if (!allow('receiptScan')) {
      return;
    }

    input?.click();
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !validate(file, toast, t)) {
      return;
    }

    setReceiptFile(file);
    void scanReceipt(file);
  };

  const scanReceipt = async (file: File) => {
    const result = await ocr.scan(file);

    if ('success' === result.status) {
      ocr.announceFilled(prefillRef.current(result.parsed));
    }
  };

  return {
    receiptFile,
    isScanning: 'loading' === ocr.status,
    progress: ocr.progress,
    receiptOptions: buildReceiptOptions(receiptFile),
    openPicker,
    handleChange,
    cancel: ocr.cancel,
  };
};

export type UseQuickReceiptScanReturn = ReturnType<typeof useQuickReceiptScan>;

type Toast = ReturnType<typeof useToast>['toast'];

const validate = (file: File, toast: Toast, t: TranslateFunction): boolean => {
  if (!RECEIPT_ALLOWED_TYPES.includes(file.type)) {
    toast({ variant: 'destructive', description: t('receipt.invalidType') });

    return false;
  }
  if (file.size > RECEIPT_MAX_FILE_SIZE) {
    toast({
      variant: 'destructive',
      description: t('receipt.fileTooLarge'),
    });

    return false;
  }

  return true;
};

const buildReceiptOptions = (
  receiptFile: File | null,
): ReceiptOptions | undefined => {
  if (!receiptFile) {
    return undefined;
  }

  return {
    receiptFile,
    shouldRemoveExistingReceipt: false,
    existingReceiptPath: null,
  };
};
