import { amountToInput } from '@/constants/utils';

const WHOLE_AMOUNT = /[.,]00$/;

// An input value without its cents when it has none.
export const wholeInput = (amount: number, currency: string): string =>
  amountToInput(amount, currency).replace(WHOLE_AMOUNT, '');
