import { parseCurrencyInput } from '@/constants/utils';
import { amountSchema } from '@/pages/plan/allocationValidations';

export const isAmount = (typed: string): boolean =>
  amountSchema.safeParse({ amount: typed }).success;

export const isAmountOrEmpty = (typed: string): boolean =>
  '' === typed || isAmount(typed);

export const amountOrZero = (typed: string): number => {
  if (isAmount(typed)) {
    return parseCurrencyInput(typed);
  } else {
    return 0;
  }
};
