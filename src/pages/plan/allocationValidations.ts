import * as z from 'zod';
import { parseCurrencyInput } from '@/constants/utils';
import {
  AMOUNT_PATTERN,
  MAX_BUDGET_AMOUNT,
  SAFE_STRING,
} from '@/constants/validations';

const NAME_LIMIT = 60;

const amount = z
  .string()
  .refine(
    (value) => '' === value || AMOUNT_PATTERN.test(value),
    'validation.amountInvalid',
  )
  .refine(
    (value) => MAX_BUDGET_AMOUNT >= parseCurrencyInput(value),
    'validation.amountMax10M',
  );

const requiredAmount = amount.refine(
  (value) => '' !== value,
  'validation.amountRequired',
);

export const amountSchema = z.object({ amount: requiredAmount });

export type AmountFormData = z.infer<typeof amountSchema>;

export const NEW_SOURCE = 'new';
export const NO_SOURCE = 'none';

export const allocationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'fullPlan.form.nameRequired')
      .max(NAME_LIMIT, 'fullPlan.form.nameTooLong')
      .regex(SAFE_STRING, 'validation.descriptionInvalid'),
    icon: z.string(),
    kind: z.enum(['flexible', 'fixed', 'reserve', 'investment', 'goal']),
    cadence: z.enum(['weekly', 'monthly']),
    amount: requiredAmount,
    source: z.string(),
    newSource: z.string().trim().max(NAME_LIMIT, 'fullPlan.form.nameTooLong'),
    opening: amount,
    target: amount,
    targetDate: z.date().optional(),
    categoryIds: z.array(z.string()),
    billIds: z.array(z.string()),
  })
  .refine((data) => NEW_SOURCE !== data.source || '' !== data.newSource, {
    message: 'fullPlan.form.nameRequired',
    path: ['newSource'],
  });

export type AllocationFormData = z.infer<typeof allocationSchema>;
