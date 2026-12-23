import { useState } from 'react';
import type { Expense } from '@/types/Expense';

export type UseExpenseAttachmentsReturn = {
  receiptFile: File | null;
  shouldRemoveExistingReceipt: boolean;
  shouldShowDetails: boolean;
  setReceiptFile: (file: File | null) => void;
  removeReceipt: () => void;
  toggleDetails: () => void;
};

// The optional half of the expense form — the receipt and the details drawer.
// Kept out of the form component because none of it participates in
// validation; it is pure UI state that rides along to the submit handler.
export const useExpenseAttachments = (
  expense?: Expense,
): UseExpenseAttachmentsReturn => {
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [shouldRemoveExistingReceipt, setShouldRemoveExistingReceipt] =
    useState(false);
  // An expense that already carries a tag or a receipt opens with the drawer
  // down, so the thing the user came back to edit is on screen.
  const [shouldShowDetails, setShouldShowDetails] = useState(() =>
    hasTagOrReceipt(expense),
  );

  return {
    receiptFile,
    shouldRemoveExistingReceipt,
    shouldShowDetails,
    setReceiptFile,
    removeReceipt: () => setShouldRemoveExistingReceipt(true),
    toggleDetails: () => setShouldShowDetails((prev) => !prev),
  };
};

const hasTagOrReceipt = (expense: Expense | undefined): boolean => {
  if (undefined === expense) {
    return false;
  }

  return isFilled(expense.tag_id) || isFilled(expense.receipt_path);
};

const isFilled = (value: string | null | undefined): boolean =>
  undefined !== value && null !== value && '' !== value;
