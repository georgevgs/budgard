import { formatCurrency } from '@/constants/utils';

const TRAILING_CENTS = /^(.*)([.,]\d{2})(\D*)$/;

/**
 * A formatted amount cut at its cents, so a figure can set them a size step
 * down (`.type-fraction`). Splitting on the last separator rather than
 * formatting twice keeps every locale's grouping, currency position and
 * decimal mark exactly as Intl produced them.
 */
export const splitAmount = (
  amount: number,
  currency: string,
): { whole: string; fraction: string } => {
  const text = formatCurrency(amount, currency);
  const match = TRAILING_CENTS.exec(text);

  if (null === match) {
    return { whole: text, fraction: '' };
  } else {
    return { whole: match[1], fraction: `${match[2]}${match[3]}` };
  }
};
