import type { ReactElement, CSSProperties } from 'react';
import { cn } from '@/constants/utils.ts';
import type { EmbeddedCategory } from '@/types/Category.ts';
import { getColorDiscStyle } from '@/constants/categoryColor';

type CategoryBadgeProps = {
  category: EmbeddedCategory;
  className?: string;
};

// A category, as a chip. The fill is the category's own hue in the same flat,
// vivid tone the transaction hero uses, with a white label that stays readable
// on every one of the twenty-four swatches. No 3D icon, a 3D object sits on a
// quiet tile and never on a coloured fill.
export const CategoryBadge = ({
  category,
  className,
}: CategoryBadgeProps): ReactElement => {
  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        className,
      )}
      style={getBadgeStyle(category.color)}
    >
      {category.name}
    </div>
  );
};

const getBadgeStyle = (color: string): CSSProperties => {
  return getColorDiscStyle(color);
};
