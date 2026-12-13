import { describe, expect, it } from 'vitest';
import { todayIso } from '@/constants/dates';
import { decideQuickPrefill } from '@/pages/expenses/utils/quickReceiptPrefill';
import type { ParsedReceipt } from '@/pages/expenses/utils/receiptParse';

const parsedReceipt: ParsedReceipt = {
  amount: 12.5,
  merchant: 'SHOP',
  date: new Date(2026, 1, 1),
};

const emptyDraft = { isAmountEmpty: true, name: '', date: todayIso() };

describe('decideQuickPrefill', () => {
  it('fills all three on an empty draft', () => {
    expect(decideQuickPrefill(parsedReceipt, emptyDraft)).toEqual({
      amount: 12.5,
      name: 'SHOP',
      date: '2026-02-01',
    });
  });

  it('keeps an amount the user already entered', () => {
    const result = decideQuickPrefill(parsedReceipt, {
      ...emptyDraft,
      isAmountEmpty: false,
    });

    expect(result.amount).toBeNull();
  });

  it('keeps a typed name', () => {
    const result = decideQuickPrefill(parsedReceipt, {
      ...emptyDraft,
      name: 'Already typed',
    });

    expect(result.name).toBeNull();
  });

  it('keeps a date that is not today', () => {
    const result = decideQuickPrefill(parsedReceipt, {
      ...emptyDraft,
      date: '2026-03-10',
    });

    expect(result.date).toBeNull();
  });

  it('skips a parsed date equal to today', () => {
    const result = decideQuickPrefill(
      { ...parsedReceipt, date: new Date() },
      emptyDraft,
    );

    expect(result.date).toBeNull();
  });

  it('returns nothing for an empty receipt', () => {
    expect(
      decideQuickPrefill(
        { amount: null, merchant: null, date: null },
        emptyDraft,
      ),
    ).toEqual({ amount: null, name: null, date: null });
  });
});
