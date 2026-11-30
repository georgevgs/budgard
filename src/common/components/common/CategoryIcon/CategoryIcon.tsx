import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import { toNameKey } from '@/constants/names';
import { cn } from '@/constants/utils';
import type { Category } from '@/types/Category';

type CategoryIdentity = Pick<Category, 'name' | 'icon' | 'type'>;

type CategoryIconProps = {
  category: CategoryIdentity | null | undefined;
  className?: string;
};

const CategoryIcon = ({ category, className }: CategoryIconProps) => {
  return (
    <Emoji3D
      emoji={getCategoryEmoji(category)}
      className={cn('h-4 w-4', className)}
    />
  );
};

export default CategoryIcon;

const getCategoryEmoji = (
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
