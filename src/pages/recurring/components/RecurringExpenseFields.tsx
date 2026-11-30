import { useTranslation } from 'react-i18next';
import type { UseFormReturn } from 'react-hook-form';
import { Input } from '@/common/ui/input';
import CategoryIcon from '@/common/components/common/CategoryIcon/CategoryIcon';
import { CurrencyInput } from '@/common/ui/currency-input';
import { Label } from '@/common/ui/label';
import {
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/common/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/ui/select';
import type { RecurringExpenseFormData } from '@/pages/recurring/validations';
import type { Category } from '@/types/Category';

type RecurringExpenseFieldsProps = {
  form: UseFormReturn<RecurringExpenseFormData>;
  categories: Category[];
};

export const RecurringExpenseFields = ({
  form,
  categories,
}: RecurringExpenseFieldsProps) => {
  const { t } = useTranslation();

  return (
    <>
      <FormField
        control={form.control}
        name="amount"
        render={({ field }) => (
          <FormItem>
            <Label>{t('recurring.amount')}</Label>
            <FormControl>
              <CurrencyInput
                currency="EUR"
                value={field.value ?? ''}
                onChange={field.onChange}
                placeholder={t('common.amountZero')}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <Label>{t('recurring.description')}</Label>
            <FormControl>
              <Input
                placeholder={t('recurring.descriptionPlaceholder')}
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="category_id"
        render={({ field }) => (
          <FormItem>
            <Label>{t('recurring.category')}</Label>
            <Select onValueChange={field.onChange} defaultValue={field.value}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder={t('recurring.selectCategory')} />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="none">
                  {t('recurring.noCategory')}
                </SelectItem>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    <div className="flex items-center gap-2">
                      <CategoryIcon category={category} />
                      {category.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
};
