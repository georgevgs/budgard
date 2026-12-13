import { useTranslation } from 'react-i18next';
import type { UseFormReturn } from 'react-hook-form';
import { DatePickerField } from '@/common/ui/date-picker-field';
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

const frequencyValues = [
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'yearly',
] as const;

type RecurringScheduleFieldsProps = {
  form: UseFormReturn<RecurringExpenseFormData>;
  isEditing: boolean;
};

export const RecurringScheduleFields = ({
  form,
  isEditing,
}: RecurringScheduleFieldsProps) => {
  const { t } = useTranslation();

  const isStartDateDisabled = (date: Date) => {
    if (isEditing) {
      return false;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return date < today;
  };

  const isEndDateDisabled = (date: Date) => date < form.getValues('start_date');

  return (
    <>
      <FormField
        control={form.control}
        name="frequency"
        render={({ field }) => (
          <FormItem>
            <Label>{t('recurring.frequency')}</Label>
            <Select onValueChange={field.onChange} defaultValue={field.value}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder={t('recurring.selectFrequency')} />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {frequencyValues.map((freq) => (
                  <SelectItem key={freq} value={freq}>
                    <div className="flex flex-col items-start text-left">
                      <span>{t(`recurring.frequencies.${freq}`)}</span>
                      <span className="text-xs text-muted-foreground">
                        {t(`recurring.frequencyDescriptions.${freq}`)}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-4">
        <FormField
          control={form.control}
          name="start_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <Label>{t('recurring.startDateLabel')}</Label>
              <DatePickerField
                className="h-auto min-h-12 whitespace-normal"
                value={field.value}
                onChange={field.onChange}
                placeholder={t('recurring.pickDate')}
                disabled={isStartDateDisabled}
              />
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="end_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <Label>{t('recurring.endDateLabel')}</Label>
              <DatePickerField
                className="h-auto min-h-12 whitespace-normal"
                value={field.value}
                onChange={field.onChange}
                placeholder={t('recurring.noEndDate')}
                disabled={isEndDateDisabled}
              />
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </>
  );
};
