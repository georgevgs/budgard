import { toNameKey } from '@/constants/names';
import type { Category } from '@/types/Category';

export type CategoryIdentity = Pick<Category, 'name' | 'icon' | 'type'>;

export const getCategoryEmoji = (
  category: CategoryIdentity | null | undefined,
): string => {
  if (null === category || undefined === category) {
    return '🏷️';
  }

  const { icon, name, type } = category;
  if (null !== icon && undefined !== icon && '' !== icon.trim()) {
    return icon;
  } else {
    const nameKey = toNameKey(name);
    if ('income' === type) {
      return INCOME_ICONS.get(nameKey) ?? '💰';
    } else {
      return EXPENSE_ICONS.get(nameKey) ?? '🏷️';
    }
  }
};

const EXPENSE_ICONS = new Map([
  ['food', '🍔'],
  ['φαγητό', '🍔'],
  ['groceries', '🛒'],
  ['σούπερ μάρκετ', '🛒'],
  ['housing', '🏠'],
  ['στέγαση', '🏠'],
  ['rent', '🏠'],
  ['ενοίκιο', '🏠'],
  ['transport', '🚗'],
  ['transportation', '🚗'],
  ['μεταφορές', '🚗'],
  ['entertainment', '🎬'],
  ['ψυχαγωγία', '🎬'],
  ['subscriptions', '📱'],
  ['συνδρομές', '📱'],
  ['health', '💊'],
  ['healthcare', '💊'],
  ['υγεία', '💊'],
  ['shopping', '👕'],
  ['αγορές', '👕'],
  ['utilities', '💡'],
  ['λογαριασμοί', '💡'],
  ['personal care', '💇'],
  ['προσωπική φροντίδα', '💇'],
  ['travel', '✈️'],
  ['ταξίδια', '✈️'],
]);

const INCOME_ICONS = new Map([
  ['salary', '💼'],
  ['μισθός', '💼'],
  ['freelance', '💻'],
  ['refund', '↩️'],
  ['επιστροφή', '↩️'],
  ['gift', '🎁'],
  ['δώρο', '🎁'],
  ['investment', '📈'],
  ['επένδυση', '📈'],
]);
