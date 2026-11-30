import CategoryIcon from '@/common/components/common/CategoryIcon/CategoryIcon';
import { useTranslation } from 'react-i18next';
import { cn } from '@/constants/utils';
import { haptics } from '@/constants/haptics';
import type { Category } from '@/types/Category';

type QuickAddCategoriesProps = {
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

// A horizontal run of chips rather than a select: picking a category is the
// second of the two taps this screen exists to make cheap, and a dropdown
// turns it into three plus a scroll.
//
// `touch-action: pan-x` is what makes the swipe feel like a swipe. Without it
// the browser waits to see whether a drag is horizontal or vertical, and the
// vertical reading dismisses the sheet — so a slightly diagonal flick pulled
// the whole sheet down instead of moving the strip.
export const QuickAddCategories = ({
  categories,
  selectedId,
  onSelect,
}: QuickAddCategoriesProps) => {
  const { t } = useTranslation();

  if (categories.length === 0) {
    return null;
  }

  return (
    <div
      // -my-1/py-1 is headroom, not spacing: the selected chip draws its ring
      // outside its own box, and a scroll container with no vertical padding
      // clips the top of that ring against the amount above.
      className="-mx-5 -my-1 flex snap-x snap-proximity gap-2 overflow-x-auto overscroll-x-contain scroll-px-5 px-5 py-1 scrollbar-none"
      style={{ touchAction: 'pan-x' }}
      role="radiogroup"
      aria-label={t('expenses.category')}
    >
      {categories.map((category) => (
        <button
          key={category.id}
          type="button"
          role="radio"
          aria-checked={category.id === selectedId}
          onClick={() => select(category.id, selectedId, onSelect)}
          className={cn(
            'flex h-11 shrink-0 snap-start items-center gap-1.5 rounded-full pr-3.5 pl-2 text-base font-[650] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            chipTone(category.id === selectedId),
          )}
        >
          <CategoryIcon category={category} className="size-7" />
          {category.name}
        </button>
      ))}
    </div>
  );
};

// Tapping the selected chip again clears it, so a mis-tap does not force the
// user to hunt for an "uncategorised" option that does not exist here.
const select = (
  id: string,
  selectedId: string | null,
  onSelect: (id: string | null) => void,
) => {
  haptics.selection();
  if (id === selectedId) {
    onSelect(null);

    return;
  }

  onSelect(id);
};

// The chosen category is orange with a white label, the colour of selection,
// and the rest sit on a quiet grey. The label is 16px / 650 so white on the
// orange stays readable.
const chipTone = (isSelected: boolean): string => {
  if (isSelected) {
    return 'bg-primary text-primary-foreground';
  } else {
    return 'bg-muted text-foreground';
  }
};
