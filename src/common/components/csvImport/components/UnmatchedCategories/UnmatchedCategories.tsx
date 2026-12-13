import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/ui/select';
import type { Category } from '@/types/Category';

type UnmatchedCategoriesProps = {
  isVisible: boolean;
  names: string[];
  categories: Category[];
  categoryMappings: Map<string, string | null>;
  onCategoryMap: (name: string, id: string | null) => void;
};

const UnmatchedCategories = ({
  isVisible,
  names,
  categories,
  categoryMappings,
  onCategoryMap,
}: UnmatchedCategoriesProps) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium">{t('import.unmatchedCategories')}</p>
        <div className="space-y-2 max-h-32 overflow-y-auto">
          {names.map((name) => (
            <div key={name} className="flex items-center gap-2">
              <span className="text-sm flex-1 truncate">{name}</span>
              <Select
                value={getSelectValue(categoryMappings, name)}
                onValueChange={(value) =>
                  onCategoryMap(name, parseCategoryMapValueOrNull(value))
                }
              >
                <SelectTrigger
                  className="w-40"
                  aria-label={t('import.mapCategoryTo', { name })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SKIP_VALUE}>
                    {t('import.skipCategory')}
                  </SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      </div>
    );
  } else {
    return null;
  }
};

export default UnmatchedCategories;

const SKIP_VALUE = '_skip';

const getSelectValue = (
  categoryMappings: Map<string, string | null>,
  name: string,
): string => {
  const categoryId = categoryMappings.get(name);

  if (undefined !== categoryId && null !== categoryId && '' !== categoryId) {
    return categoryId;
  } else {
    return SKIP_VALUE;
  }
};

const parseCategoryMapValueOrNull = (value: string): string | null => {
  if (SKIP_VALUE === value) {
    return null;
  } else {
    return value;
  }
};
