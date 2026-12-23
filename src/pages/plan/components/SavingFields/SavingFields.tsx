import { useTranslation } from 'react-i18next';
import type { UseFormReturn } from 'react-hook-form';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { CurrencyInput } from '@/common/ui/currency-input';
import { DatePickerField } from '@/common/ui/date-picker-field';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/common/ui/form';
import type { AllocationFormData } from '@/pages/plan/allocationValidations';

type SavingFieldsProps = {
  form: UseFormReturn<AllocationFormData>;
  isVisible: boolean;
};

const AMOUNT_FIELDS = ['opening', 'target'] as const;

const SavingFields = ({ form, isVisible }: SavingFieldsProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const dateLocale = useDateLocale();

  if (isVisible) {
    return (
      <>
        {AMOUNT_FIELDS.map((name) => (
          <FormField
            key={name}
            control={form.control}
            name={name}
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t(`fullPlan.form.${name}`)}</FormLabel>
                <FormControl>
                  <CurrencyInput
                    currency={defaultCurrency}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t('common.amountZero')}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
        <FormField
          control={form.control}
          name="targetDate"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel>{t('fullPlan.form.targetDate')}</FormLabel>
              <DatePickerField
                className="h-auto min-h-10 px-3 whitespace-normal"
                value={field.value}
                onChange={field.onChange}
                placeholder={t('fullPlan.form.noDate')}
                locale={dateLocale}
              />
            </FormItem>
          )}
        />
      </>
    );
  } else {
    return null;
  }
};

export default SavingFields;
