import { useTranslation } from 'react-i18next';
import type { UseFormReturn } from 'react-hook-form';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/common/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/common/ui/popover';
import CategoryIcon from '@/common/components/common/CategoryIcon/CategoryIcon';
import { Button } from '@/common/ui/button';
import { Input } from '@/common/ui/input';
import { cn } from '@/constants/utils';
import {
  renderCategoryButtonContent,
  renderBottomAction,
} from '@/pages/income/utils/incomeFormHelpers';
import type { UseIncomeCategoryPickerReturn } from '@/pages/income/hooks/useIncomeCategoryPicker';
import type { IncomeFormData } from '@/pages/income/validations';

type IncomeCategoryFieldProps = {
  form: UseFormReturn<IncomeFormData>;
  picker: UseIncomeCategoryPickerReturn;
};

export const IncomeCategoryField = ({
  form,
  picker,
}: IncomeCategoryFieldProps) => {
  const { t } = useTranslation();

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') {
      return;
    }

    e.preventDefault();
    if (
      picker.filteredCategories.length === 1 &&
      !picker.shouldShowCreateOption
    ) {
      picker.handleCategorySelect(picker.filteredCategories[0].id);
    } else if (picker.shouldShowCreateOption) {
      picker.handleCategoryCreateInline();
    }
  };

  return (
    <FormField
      control={form.control}
      name="category_id"
      render={() => (
        <FormItem>
          <FormLabel>{t('income.categoryLabel')}</FormLabel>
          <Popover
            open={picker.isCategoryPopoverOpen}
            onOpenChange={picker.setIsCategoryPopoverOpen}
            modal={false}
          >
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  type="button"
                  variant="outline"
                  className={cn(
                    'h-auto min-h-10 w-full justify-between px-3 font-normal whitespace-normal',
                    !picker.selectedCategory && 'text-muted-foreground',
                  )}
                >
                  {renderCategoryButtonContent(picker.selectedCategory, t)}
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent
              className="w-(--radix-popover-trigger-width) p-0 flex flex-col"
              align="start"
              style={{
                maxHeight:
                  'min(360px, var(--radix-popover-content-available-height))',
              }}
            >
              <div className="p-2 shrink-0">
                <Input
                  placeholder={t('income.searchOrCreateCategory')}
                  value={picker.categorySearch}
                  onChange={(e) => picker.setCategorySearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  autoFocus
                />
              </div>
              <div
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
                style={{ touchAction: 'pan-y' }}
              >
                <button
                  type="button"
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-accent focus-visible:outline-none focus-visible:bg-accent text-left text-muted-foreground"
                  onClick={() => picker.handleCategorySelect('none')}
                >
                  {t('income.noCategory')}
                </button>
                {picker.filteredCategories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-accent focus-visible:outline-none focus-visible:bg-accent text-left"
                    onClick={() => picker.handleCategorySelect(category.id)}
                  >
                    <CategoryIcon category={category} />
                    {category.name}
                  </button>
                ))}
              </div>
              {/* Sticky footer — always visible regardless of list scroll */}
              <div className="shrink-0">
                {renderBottomAction(
                  picker.shouldShowCreateOption,
                  picker.isCreatingCategory,
                  picker.trimmedSearch,
                  picker.handleCategoryCreateInline,
                  picker.handleOpenManager,
                  t,
                )}
              </div>
            </PopoverContent>
          </Popover>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
