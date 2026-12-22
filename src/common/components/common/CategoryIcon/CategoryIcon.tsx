import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import {
  getCategoryEmoji,
  type CategoryIdentity,
} from '@/constants/categoryEmoji';
import { cn } from '@/constants/utils';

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
