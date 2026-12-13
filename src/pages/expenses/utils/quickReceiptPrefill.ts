import { toIsoDate, todayIso } from '@/constants/dates';
import type { ParsedReceipt } from '@/pages/expenses/utils/receiptParse';

export type QuickPrefillDraft = {
  isAmountEmpty: boolean;
  name: string;
  date: string;
};

export type QuickPrefill = {
  amount: number | null;
  name: string | null;
  date: string | null;
};

export const decideQuickPrefill = (
  parsed: ParsedReceipt,
  draft: QuickPrefillDraft,
): QuickPrefill => {
  return {
    amount: decideAmountOrNull(parsed, draft),
    name: decideNameOrNull(parsed, draft),
    date: decideDateOrNull(parsed, draft),
  };
};

const decideAmountOrNull = (
  parsed: ParsedReceipt,
  draft: QuickPrefillDraft,
): number | null => {
  if (null !== parsed.amount && draft.isAmountEmpty) {
    return parsed.amount;
  } else {
    return null;
  }
};

const decideNameOrNull = (
  parsed: ParsedReceipt,
  draft: QuickPrefillDraft,
): string | null => {
  if (null !== parsed.merchant && '' === draft.name.trim()) {
    return parsed.merchant;
  } else {
    return null;
  }
};

const decideDateOrNull = (
  parsed: ParsedReceipt,
  draft: QuickPrefillDraft,
): string | null => {
  if (null !== parsed.date && draft.date === todayIso()) {
    const parsedDate = toIsoDate(parsed.date);

    if (parsedDate !== draft.date) {
      return parsedDate;
    } else {
      return null;
    }
  } else {
    return null;
  }
};
