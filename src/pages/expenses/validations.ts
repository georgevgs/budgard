import * as z from 'zod';
import { parseCurrencyInput } from '@/constants/utils';
import {
  AMOUNT_PATTERN,
  MAX_TRANSACTION_AMOUNT,
  expenseDescriptionSchema,
  isNotFutureDated,
} from '@/constants/validations';

// Expense validation schema
export const expenseSchema = z.object({
  amount: z
    .string()
    .min(1, 'validation.amountRequired')
    .regex(AMOUNT_PATTERN, 'validation.amountInvalid')
    .refine((val) => {
      const amount = parseCurrencyInput(val);

      return 0 < amount && MAX_TRANSACTION_AMOUNT >= amount;
    }, 'validation.amountMax1M'),
  // Left blank, the category name is saved instead, see describeExpense.
  description: z.union([z.literal(''), expenseDescriptionSchema]),
  category_id: z.string(),
  allocation_id: z.string().nullish(),
  payment_source_id: z.string().nullish(),
  tag_id: z.string().optional(),
  // Additional tags beyond the primary (Pro). The form enforces the free
  // tier's single-tag limit; the expense_tags table enforces it server-side.
  extra_tag_ids: z.array(z.string()).optional(),
  date: z
    .date({
      error: 'validation.dateRequired',
    })
    .refine(isNotFutureDated, 'validation.dateInFuture'),
});

// Types
export type ExpenseFormData = z.infer<typeof expenseSchema>;
