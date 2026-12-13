import { useEffect } from 'react';
import { isSameDay } from 'date-fns';
import type { UseFormReturn } from 'react-hook-form';
import { useProGate } from '@/common/hooks/useProGate';
import { useReceiptOcr } from '@/pages/expenses/hooks/useReceiptOcr';
import type { ParsedReceipt } from '@/pages/expenses/utils/receiptParse';
import { formatCurrencyInput } from '@/constants/utils';
import type { ExpenseFormData } from '@/pages/expenses/validations';

type UseReceiptScanArgs = {
  form: UseFormReturn<ExpenseFormData>;
  receiptFile: File | null;
};

export const useReceiptScan = ({ form, receiptFile }: UseReceiptScanArgs) => {
  const { allow } = useProGate();
  const ocr = useReceiptOcr();
  const { cancel } = ocr;

  // Changing or removing the image invalidates an in-flight scan.
  useEffect(() => {
    cancel();
  }, [receiptFile, cancel]);

  const handleScan = async () => {
    if (
      allow('receiptScan') &&
      null !== receiptFile &&
      'loading' !== ocr.status
    ) {
      const result = await ocr.scan(receiptFile);

      if ('success' === result.status) {
        ocr.announceFilled(prefillFields(form, result.parsed));
      }
    }
  };

  return {
    isScanning: 'loading' === ocr.status,
    progress: ocr.progress,
    handleScan,
    handleCancel: ocr.cancel,
  };
};

export type UseReceiptScanReturn = ReturnType<typeof useReceiptScan>;

// Fills only fields the user hasn't provided: empty amount/description, and a
// date still sitting on the untouched new-expense default (today). Editing an
// existing expense marks nothing empty, so a scan never clobbers saved data.
const prefillFields = (
  form: UseFormReturn<ExpenseFormData>,
  parsed: ParsedReceipt,
): number => {
  let filled = 0;

  if (parsed.amount !== null && form.getValues('amount').trim() === '') {
    // toFixed keeps the cents a receipt always carries (12,50 — not 12,5).
    form.setValue(
      'amount',
      formatCurrencyInput(parsed.amount.toFixed(2).replace('.', ',')),
      { shouldValidate: true, shouldDirty: true },
    );
    filled += 1;
  }

  if (parsed.merchant !== null && form.getValues('description').trim() === '') {
    form.setValue('description', parsed.merchant, {
      shouldValidate: true,
      shouldDirty: true,
    });
    filled += 1;
  }

  if (parsed.date !== null && canFillDate(form, parsed.date)) {
    form.setValue('date', parsed.date, {
      shouldValidate: true,
      shouldDirty: true,
    });
    filled += 1;
  }

  return filled;
};

const canFillDate = (
  form: UseFormReturn<ExpenseFormData>,
  parsedDate: Date,
): boolean => {
  if (form.formState.dirtyFields.date) {
    return false;
  }

  const currentDate = form.getValues('date');

  // Only the untouched new-expense default (today) is considered "empty",
  // and a receipt dated today would be a visual no-op — skip it.
  return (
    isSameDay(currentDate, new Date()) && !isSameDay(parsedDate, currentDate)
  );
};
