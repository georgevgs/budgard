import { useTranslation } from 'react-i18next';
import Plus from 'lucide-react/dist/esm/icons/plus';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import Pencil from 'lucide-react/dist/esm/icons/pencil';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import CategoryIcon from '@/common/components/common/CategoryIcon/CategoryIcon';
import { Button } from '@/common/ui/button';
import type { TranslateFunction } from '@/constants/translate';
import {
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from '@/common/ui/dialog';
import { ConfirmDestructiveDialog } from '@/common/components/common/ConfirmDestructiveDialog';
import { CategoryDeleteDialog } from '@/common/components/categories/CategoryDeleteDialog';
import { useCategoryManager } from '@/common/components/categories/hooks/useCategoryManager';
import { useDataConfig } from '@/common/contexts/DataContext';
import type { Category, CategoryType } from '@/types/Category';
import { CategoryForm } from '@/common/components/categories/CategoryForm';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import { cn } from '@/constants/utils';

type CategoryManagerProps = {
  categoryType?: CategoryType;
  onBack?: () => void;
};

export const CategoryManager = ({
  categoryType = 'expense',
  onBack,
}: CategoryManagerProps = {}) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const manager = useCategoryManager(categoryType);

  if (manager.view.type === 'form') {
    return (
      <CategoryForm
        category={manager.view.category}
        categoryType={categoryType}
        onBack={manager.showList}
        onClose={manager.showList}
      />
    );
  }

  return (
    <>
      <div
        className="flex justify-center pt-3 pb-2 sm:hidden shrink-0"
        data-drag-handle
      >
        <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full" />
      </div>

      <div className="shrink-0 px-5 pb-5 pt-2 sm:px-6 sm:pt-4">
        <div className="flex items-start gap-2" data-draggable-area>
          {renderBackButton(onBack, t)}
          <DialogHeader
            className={cn('min-w-0 flex-1 sm:pr-10', titleAlign(onBack))}
          >
            <DialogTitle className="text-xl">
              {renderManagerTitle(categoryType, t)}
            </DialogTitle>
            <DialogDescription>
              {renderManagerDescription(categoryType, t)}
            </DialogDescription>
          </DialogHeader>
        </div>
      </div>

      <div
        className="overflow-y-auto flex-1 min-h-0 px-5 sm:px-6 overscroll-contain"
        style={{ touchAction: 'pan-y' }}
      >
        {renderCategoryList(
          manager.categories,
          categoryType,
          t,
          manager.editCategory,
          manager.requestDelete,
        )}
      </div>

      <div className="shrink-0 border-t border-border/50 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-3">
        <Button
          variant="secondary"
          size="sm"
          className="h-auto min-h-12 w-full rounded-[1.5rem] whitespace-normal"
          onClick={manager.handleAddClick}
        >
          <Plus className="h-4 w-4 shrink-0" />
          {renderAddButtonLabel(categoryType, t)}
        </Button>
      </div>

      {renderDeleteDialogs(manager, defaultCurrency, t)}
    </>
  );
};

// Beside a back button the title starts at the button, alone it is centered.
const titleAlign = (onBack: (() => void) | undefined): string => {
  if (undefined === onBack) {
    return '';
  } else {
    return 'pt-1.5 text-left';
  }
};

const renderBackButton = (
  onBack: (() => void) | undefined,
  t: TranslateFunction,
) => {
  if (!onBack) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="-ml-2.5 h-11 w-11 shrink-0 rounded-full"
      onClick={onBack}
      aria-label={t('common.back')}
    >
      <ArrowLeft className="h-4 w-4" />
    </Button>
  );
};

// A category with nothing tied to it gets the plain "are you sure" dialog; one
// with expenses (or income rows) attached gets the impact-aware dialog, which
// also offers moving them into another category instead of going Uncategorized.
const renderDeleteDialogs = (
  manager: ReturnType<typeof useCategoryManager>,
  currency: string,
  t: TranslateFunction,
) => {
  const hasImpact =
    manager.deleteImpact !== null && manager.deleteImpact.count > 0;

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      manager.cancelDelete();
    }
  };

  return (
    <>
      <ConfirmDestructiveDialog
        open={manager.deleteTarget !== null && !hasImpact}
        title={t('categories.deleteCategory')}
        description={t('categories.deleteConfirmation', {
          name: manager.deleteTarget?.name,
        })}
        confirmLabel={t('common.delete')}
        onOpenChange={handleOpenChange}
        onConfirm={() => manager.handleConfirmDelete(null)}
      />
      <CategoryDeleteDialog
        open={manager.deleteTarget !== null && hasImpact}
        category={manager.deleteTarget}
        impact={manager.deleteImpact}
        mergeCandidates={manager.mergeCandidates}
        currency={currency}
        onOpenChange={handleOpenChange}
        onConfirm={manager.handleConfirmDelete}
      />
    </>
  );
};

const renderManagerTitle = (type: CategoryType, t: TranslateFunction) => {
  if (type === 'income') {
    return t('income.manageSources');
  }

  return t('categories.title');
};

const renderManagerDescription = (type: CategoryType, t: TranslateFunction) => {
  if (type === 'income') {
    return t('income.manageDescription');
  }

  return t('categories.manageDescription');
};

const renderAddButtonLabel = (type: CategoryType, t: TranslateFunction) => {
  if (type === 'income') {
    return t('income.addSource');
  }

  return t('categories.addCategory');
};

const renderCategoryList = (
  categories: Category[],
  type: CategoryType,
  t: TranslateFunction,
  onEdit: (category: Category) => void,
  onDelete: (category: Category) => void,
) => {
  if (categories.length === 0) {
    return renderEmptyState(type, t);
  }

  return (
    <div className="divide-y divide-border/30">
      {categories.map((category) => (
        <div
          key={category.id}
          className="flex flex-wrap items-center gap-x-2.5 gap-y-1 py-2 group"
        >
          <span className="object-tile flex h-7 w-7 shrink-0 items-center justify-center rounded-[32%]">
            <CategoryIcon category={category} className="h-[68%] w-[68%]" />
          </span>
          <span className="min-w-0 flex-[1_1_6rem] text-sm font-medium">
            {category.name}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              className="-my-1.5 h-11 w-11 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => onEdit(category)}
              aria-label={t('categories.editCategory')}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="-my-1.5 h-11 w-11 shrink-0 text-muted-foreground hover:text-destructive-ink"
              onClick={() => onDelete(category)}
              aria-label={t('categories.deleteCategory')}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </span>
        </div>
      ))}
    </div>
  );
};

const renderEmptyState = (type: CategoryType, t: TranslateFunction) => {
  return (
    <div className="flex flex-col items-center text-center py-12 px-4">
      <Emoji3D emoji="🏷️" className="mb-3 h-16 w-16" />
      <p className="text-sm font-medium">{renderEmptyTitle(type, t)}</p>
      <p className="text-xs text-muted-foreground mt-1 max-w-[240px]">
        {renderEmptyHelp(type, t)}
      </p>
    </div>
  );
};

const renderEmptyTitle = (type: CategoryType, t: TranslateFunction) => {
  if (type === 'income') {
    return t('income.noSources');
  }

  return t('categories.noCategories');
};

const renderEmptyHelp = (type: CategoryType, t: TranslateFunction) => {
  if (type === 'income') {
    return t('income.emptySourcesHelp');
  }

  return t('categories.emptyHelp');
};
