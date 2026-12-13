import { describe, it, expect } from 'vitest';
import {
  MAX_BUDGET_AMOUNT,
  MAX_TRANSACTION_AMOUNT,
  RECEIPT_ALLOWED_TYPES,
  RECEIPT_MAX_FILE_SIZE,
  emailSchema,
} from '@/constants/validations';
import { budgetSchema } from '@/pages/plan/validations';
import { incomeSchema } from '@/pages/income/validations';
import english from '@/locales/en/translation.json';
import greek from '@/locales/el/translation.json';
import { categorySchema } from '@/common/components/categories/validations';
import { expenseSchema } from '@/pages/expenses/validations';
import { recurringExpenseSchema } from '@/pages/recurring/validations';
import { feedbackFormSchema } from '@/pages/settings/validations';

describe('feedbackFormSchema', () => {
  it('accepts a useful free-form message', () => {
    expect(
      feedbackFormSchema.safeParse({ message: 'The month chart was helpful.' })
        .success,
    ).toBe(true);
  });

  it('rejects empty and oversized reports', () => {
    expect(feedbackFormSchema.safeParse({ message: 'short' }).success).toBe(
      false,
    );
    expect(
      feedbackFormSchema.safeParse({ message: 'a'.repeat(2001) }).success,
    ).toBe(false);
  });
});

describe('emailSchema', () => {
  it('accepts a valid email', () => {
    expect(emailSchema.safeParse('user@gmail.com').success).toBe(true);
  });

  it('rejects an invalid email', () => {
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
  });

  it('blocks disposable email providers', () => {
    const result = emailSchema.safeParse('test@mailinator.com');
    expect(result.success).toBe(false);
  });

  it('blocks yopmail.com', () => {
    expect(emailSchema.safeParse('a@yopmail.com').success).toBe(false);
  });

  it('allows non-blocked domains', () => {
    expect(emailSchema.safeParse('user@company.io').success).toBe(true);
  });
});

describe('expenseSchema', () => {
  const validExpense = {
    amount: '50,00',
    description: 'Groceries',
    category_id: 'cat-1',
    date: new Date('2026-01-15'),
  };

  it('accepts a valid expense', () => {
    expect(expenseSchema.safeParse(validExpense).success).toBe(true);
  });

  it('rejects empty amount', () => {
    expect(
      expenseSchema.safeParse({ ...validExpense, amount: '' }).success,
    ).toBe(false);
  });

  it('rejects zero amount', () => {
    expect(
      expenseSchema.safeParse({ ...validExpense, amount: '0' }).success,
    ).toBe(false);
  });

  it('rejects amount over 1 million', () => {
    expect(
      expenseSchema.safeParse({ ...validExpense, amount: '1.000.001' }).success,
    ).toBe(false);
  });

  it('accepts European formatted amount', () => {
    expect(
      expenseSchema.safeParse({ ...validExpense, amount: '1.234,56' }).success,
    ).toBe(true);
  });

  it('accepts an empty description, the category name stands in on save', () => {
    expect(
      expenseSchema.safeParse({ ...validExpense, description: '' }).success,
    ).toBe(true);
  });

  it('rejects a description of only spaces', () => {
    expect(
      expenseSchema.safeParse({ ...validExpense, description: '   ' }).success,
    ).toBe(false);
  });

  it('rejects description over 100 characters', () => {
    expect(
      expenseSchema.safeParse({ ...validExpense, description: 'a'.repeat(101) })
        .success,
    ).toBe(false);
  });

  it('accepts optional tag_id', () => {
    expect(
      expenseSchema.safeParse({ ...validExpense, tag_id: 'tag-1' }).success,
    ).toBe(true);
  });
});

describe('categorySchema', () => {
  it('accepts valid category', () => {
    expect(
      categorySchema.safeParse({ name: 'Food', color: '#FF5733' }).success,
    ).toBe(true);
  });

  it('rejects name with invalid characters', () => {
    expect(
      categorySchema.safeParse({ name: 'Food<script>', color: '#FF5733' })
        .success,
    ).toBe(false);
  });

  it('accepts unicode characters', () => {
    expect(
      categorySchema.safeParse({ name: 'Φαγητό', color: '#FF5733' }).success,
    ).toBe(true);
  });

  it('accepts category with icon emoji', () => {
    const result = categorySchema.safeParse({
      name: 'Food',
      color: '#FF5733',
      icon: '🍔',
    });
    expect(result.success).toBe(true);
  });

  it('accepts category without icon', () => {
    const result = categorySchema.safeParse({
      name: 'Food',
      color: '#FF5733',
    });
    expect(result.success).toBe(true);
  });

  it('rejects icon longer than 4 characters', () => {
    const result = categorySchema.safeParse({
      name: 'Food',
      color: '#FF5733',
      icon: '🍔🍕🎮',
    });
    expect(result.success).toBe(false);
  });

  it('accepts empty string icon as optional', () => {
    const result = categorySchema.safeParse({
      name: 'Food',
      color: '#FF5733',
      icon: '',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid hex color format', () => {
    expect(
      categorySchema.safeParse({ name: 'Food', color: '#GGG' }).success,
    ).toBe(false);
    expect(
      categorySchema.safeParse({ name: 'Food', color: 'red' }).success,
    ).toBe(false);
    expect(
      categorySchema.safeParse({ name: 'Food', color: '#FFF' }).success,
    ).toBe(false);
  });

  it('accepts valid 6-digit hex colors', () => {
    expect(
      categorySchema.safeParse({ name: 'Food', color: '#ff5733' }).success,
    ).toBe(true);
    expect(
      categorySchema.safeParse({ name: 'Food', color: '#000000' }).success,
    ).toBe(true);
    expect(
      categorySchema.safeParse({ name: 'Food', color: '#FFFFFF' }).success,
    ).toBe(true);
  });

  it('rejects empty name', () => {
    expect(
      categorySchema.safeParse({ name: '', color: '#FF5733' }).success,
    ).toBe(false);
  });

  it('rejects name over 50 characters', () => {
    expect(
      categorySchema.safeParse({ name: 'a'.repeat(51), color: '#FF5733' })
        .success,
    ).toBe(false);
  });
});

describe('recurringExpenseSchema', () => {
  const valid = {
    amount: '100',
    description: 'Netflix',
    category_id: 'cat-1',
    frequency: 'monthly' as const,
    start_date: new Date('2026-01-01'),
  };

  it('accepts valid recurring expense', () => {
    expect(recurringExpenseSchema.safeParse(valid).success).toBe(true);
  });

  it('accepts all frequency values', () => {
    const frequencies = [
      'weekly',
      'biweekly',
      'monthly',
      'quarterly',
      'yearly',
    ] as const;
    for (const frequency of frequencies) {
      expect(
        recurringExpenseSchema.safeParse({ ...valid, frequency }).success,
      ).toBe(true);
    }
  });

  it('rejects end_date before start_date', () => {
    const result = recurringExpenseSchema.safeParse({
      ...valid,
      end_date: new Date('2025-12-01'),
    });
    expect(result.success).toBe(false);
  });

  it('accepts end_date equal to start_date', () => {
    const result = recurringExpenseSchema.safeParse({
      ...valid,
      end_date: new Date('2026-01-01'),
    });
    expect(result.success).toBe(true);
  });
});

describe('budgetSchema', () => {
  it('accepts valid budget', () => {
    expect(budgetSchema.safeParse({ amount: '5.000' }).success).toBe(true);
  });

  it('rejects zero budget', () => {
    expect(budgetSchema.safeParse({ amount: '0' }).success).toBe(false);
  });

  it('rejects amount over 10 million', () => {
    expect(budgetSchema.safeParse({ amount: '10.000.001' }).success).toBe(
      false,
    );
  });
});

describe('receipt constants', () => {
  it('allows common image types', () => {
    expect(RECEIPT_ALLOWED_TYPES).toContain('image/jpeg');
    expect(RECEIPT_ALLOWED_TYPES).toContain('image/png');
    expect(RECEIPT_ALLOWED_TYPES).toContain('image/webp');
  });

  it('has 10MB max file size', () => {
    expect(RECEIPT_MAX_FILE_SIZE).toBe(10 * 1024 * 1024);
  });
});

describe('transaction amount ceiling', () => {
  const validExpense = {
    description: 'Groceries',
    category_id: 'cat-1',
    date: new Date('2026-01-15'),
  };
  const validRecurring = {
    description: 'Netflix',
    category_id: 'cat-1',
    frequency: 'monthly' as const,
    start_date: new Date('2026-01-01'),
  };

  describe.each([
    ['expenseSchema', expenseSchema, validExpense],
    ['incomeSchema', incomeSchema, validExpense],
    ['recurringExpenseSchema', recurringExpenseSchema, validRecurring],
  ])('%s', (_name, schema, fixture) => {
    it('accepts exactly the ceiling', () => {
      expect(
        schema.safeParse({ ...fixture, amount: '1.000.000' }).success,
      ).toBe(true);
    });

    it('rejects one cent over with the 1M message', () => {
      const result = schema.safeParse({ ...fixture, amount: '1.000.000,01' });

      expect(result.success).toBe(false);
      if (false === result.success) {
        expect(result.error.issues[0].message).toBe('validation.amountMax1M');
      }
    });
  });
});

describe('budget amount ceiling', () => {
  it('accepts exactly 10 million', () => {
    expect(budgetSchema.safeParse({ amount: '10.000.000' }).success).toBe(true);
  });

  it('rejects over it with the 10M message', () => {
    const result = budgetSchema.safeParse({ amount: '10.000.000,01' });

    expect(result.success).toBe(false);
    if (false === result.success) {
      expect(result.error.issues[0].message).toBe('validation.amountMax10M');
    }
  });
});

describe.each([
  ['english', english],
  ['greek', greek],
])('%s amount ceiling copy', (_name, locale) => {
  it('prints the ceiling the code enforces', () => {
    const transactionCeiling = MAX_TRANSACTION_AMOUNT.toLocaleString('de-DE');
    const budgetCeiling = MAX_BUDGET_AMOUNT.toLocaleString('de-DE');

    expect(locale.validation.amountMax1M).toContain(transactionCeiling);
    expect(locale.import.rowErrors.amountTooLarge).toContain(
      transactionCeiling,
    );
    expect(locale.validation.amountMax10M).toContain(budgetCeiling);
  });
});
