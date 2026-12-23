import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useDialogDirty } from '@/common/hooks/useDialogDirty';
import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import type { TranslateFunction } from '@/constants/translate';
import {
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from '@/common/ui/dialog';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import { Form } from '@/common/ui/form';
import { useCategorySubmit } from '@/common/components/categories/hooks/useCategorySubmit';
import {
  categorySchema,
  type CategoryFormData,
} from '@/common/components/categories/validations';
import type { Category } from '@/types/Category';
import { CategoryFormFields } from '@/common/components/categories/CategoryFormFields';
import { type SelectableCategoryKind } from '@/common/components/categories/CategoryKindSelector';
import { swatch } from '@/design/palette';

const DEFAULT_CATEGORY_COLOR = swatch.violet;
const DEFAULT_INCOME_COLOR = swatch.mint;

type CategoryFormProps = {
  category?: Category;
  // For new categories: what type to create. Defaults to 'expense'.
  // For existing categories: ignored (we preserve the row's original type).
  categoryType?: 'expense' | 'income';
  onBack: () => void;
  onClose: () => void;
};

export const CategoryForm = ({
  category,
  categoryType = 'expense',
  onBack,
  onClose,
}: CategoryFormProps) => {
  const { t } = useTranslation();

  const isEditing = Boolean(category);
  const isIncomeCategory = getIsIncomeCategory(category, categoryType);
  const editableKind = getEditableKind(category);
  const defaultColor = getDefaultColor(isIncomeCategory);

  const form = useForm<CategoryFormData>({
    resolver: zodResolver(categorySchema),
    mode: 'onTouched',
    defaultValues: {
      name: category?.name ?? '',
      color: category?.color ?? defaultColor,
      icon: category?.icon ?? undefined,
      kind: editableKind,
    },
  });

  const { handleSubmit, isInitialized } = useCategorySubmit({
    category,
    isIncomeCategory,
    onClose,
    onNameTaken: () =>
      form.setError(
        'name',
        { type: 'validate', message: 'validation.categoryNameTaken' },
        { shouldFocus: true },
      ),
  });

  useDialogDirty(form.formState.isDirty);

  const isDisabled = getIsFormDisabled(
    form.formState.isSubmitting,
    isInitialized,
  );

  const submitLabel = getSubmitButtonText(
    form.formState.isSubmitting,
    isEditing,
    t,
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="flex shrink-0 justify-center pt-3 pb-2 sm:hidden"
        data-drag-handle
      >
        <div className="h-1.5 w-12 rounded-full bg-muted-foreground/20" />
      </div>

      <CategoryFormHeader
        isEditing={isEditing}
        isIncomeCategory={isIncomeCategory}
        isDisabled={isDisabled}
        onBack={onBack}
      />

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div
            className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pt-2 pb-6 sm:px-6"
            style={{ touchAction: 'pan-y' }}
          >
            <CategoryFormFields
              form={form}
              isIncomeCategory={isIncomeCategory}
              isDisabled={isDisabled}
            />
          </div>

          <div className="flex shrink-0 flex-wrap gap-3 border-t border-border/50 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:justify-end sm:px-6 sm:pb-3">
            <Button
              type="button"
              variant="secondary"
              onClick={onBack}
              disabled={isDisabled}
              className={SHEET_BUTTON}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={isDisabled || false === form.formState.isValid}
              className={SHEET_BUTTON}
            >
              {submitLabel}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
};

// Save stays pinned below the scroll, so it is in reach however long the
// colour and icon grids run.
const SHEET_BUTTON =
  'h-auto min-h-12 min-w-fit flex-[1_1_8rem] rounded-[1.5rem] py-2 leading-snug whitespace-normal sm:min-h-10 sm:flex-none';

// The same header as the category list it came from: back, then the title.
const CategoryFormHeader = ({
  isEditing,
  isIncomeCategory,
  isDisabled,
  onBack,
}: {
  isEditing: boolean;
  isIncomeCategory: boolean;
  isDisabled: boolean;
  onBack: () => void;
}) => {
  const { t } = useTranslation();
  const title = renderFormTitle(isEditing, isIncomeCategory, t);
  const description = renderFormDescription(isEditing, isIncomeCategory, t);

  return (
    <div className="shrink-0 px-5 pt-2 pb-5 sm:px-6 sm:pt-4">
      <div className="flex items-start gap-2" data-draggable-area>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-ml-2.5 h-11 w-11 shrink-0 rounded-full"
          onClick={onBack}
          disabled={isDisabled}
          aria-label={t('common.back')}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <DialogHeader className="min-w-0 flex-1 pt-1.5 text-left sm:pr-10">
          <DialogTitle className="text-xl">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
      </div>
    </div>
  );
};

const getIsIncomeCategory = (
  category: Category | undefined,
  categoryType: 'expense' | 'income',
): boolean => {
  if (category?.type === 'income') {
    return true;
  }
  if (!category && categoryType === 'income') {
    return true;
  }

  return false;
};

const getEditableKind = (
  category: Category | undefined,
): SelectableCategoryKind | undefined => {
  if (category?.kind === 'need') {
    return 'need';
  }
  if (category?.kind === 'want') {
    return 'want';
  }
  if (category?.kind === 'savings') {
    return 'savings';
  }

  return undefined;
};

const getDefaultColor = (isIncomeCategory: boolean) => {
  if (isIncomeCategory) {
    return DEFAULT_INCOME_COLOR;
  }

  return DEFAULT_CATEGORY_COLOR;
};

const renderFormTitle = (
  isEditing: boolean,
  isIncomeCategory: boolean,
  t: TranslateFunction,
) => {
  if (isIncomeCategory && isEditing) {
    return t('income.editSource');
  }
  if (isIncomeCategory) {
    return t('income.addSource');
  }
  if (isEditing) {
    return t('categories.editCategory');
  }

  return t('categories.addCategory');
};

const renderFormDescription = (
  isEditing: boolean,
  isIncomeCategory: boolean,
  t: TranslateFunction,
) => {
  if (isIncomeCategory && isEditing) {
    return t('income.editSourceDescription');
  }
  if (isIncomeCategory) {
    return t('income.addSourceDescription');
  }
  if (isEditing) {
    return t('categories.editDescription');
  }

  return t('categories.addDescription');
};

const getIsFormDisabled = (
  isSubmitting: boolean,
  isInitialized: boolean,
): boolean => {
  if (isSubmitting) {
    return true;
  }
  if (!isInitialized) {
    return true;
  }

  return false;
};

const getSubmitButtonText = (
  isSubmitting: boolean,
  isEditing: boolean,
  t: TranslateFunction,
): ReactNode => {
  if (isSubmitting) {
    return (
      <>
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('common.saving')}
      </>
    );
  }

  if (isEditing) {
    return t('common.update');
  }

  return t('common.add');
};
