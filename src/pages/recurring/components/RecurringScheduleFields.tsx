import { useTranslation } from 'react-i18next';
import { useWatch, type UseFormReturn } from 'react-hook-form';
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

const FREQUENCIES = ['weekly', 'biweekly', 'monthly', 'quarterly', 'yearly'];
const INTERVALS = Array.from({ length: 10 }, (_, index) => index + 1);

type RecurringScheduleFieldsProps = {
  form: UseFormReturn<RecurringExpenseFormData>;
  isEditing: boolean;
  isIncome: boolean;
};

export const RecurringScheduleFields = ({
  form,
  isEditing,
  isIncome,
}: RecurringScheduleFieldsProps) => {
  const { t } = useTranslation();
  const frequency = useWatch({ control: form.control, name: 'frequency' });

  const isStartDateDisabled = (date: Date) => {
    if (isEditing) {
      return false;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return date < today;
  };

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
                {FREQUENCIES.map((value) => (
                  <FrequencyItem
                    key={value}
                    value={value}
                    label={t(`recurring.frequencies.${value}`)}
                    description={t(`recurring.frequencyDescriptions.${value}`)}
                  />
                ))}
                <OnceItem isVisible={isIncome} />
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <IntervalField form={form} isVisible={'yearly' === frequency} />

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-4">
        <FormField
          control={form.control}
          name="start_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <Label>{t('recurring.startDateLabel')}</Label>
              <DatePickerField
                className="h-auto min-h-10 px-3 whitespace-normal"
                value={field.value}
                onChange={field.onChange}
                placeholder={t('recurring.pickDate')}
                disabled={isStartDateDisabled}
              />
              <FormMessage />
            </FormItem>
          )}
        />

        <EndDateField form={form} isVisible={'once' !== frequency} />
      </div>
    </>
  );
};

const FrequencyItem = ({
  value,
  label,
  description,
}: {
  value: string;
  label: string;
  description: string;
}) => {
  return (
    <SelectItem value={value}>
      <div className="flex flex-col items-start text-left">
        <span>{label}</span>
        <span className="text-xs text-muted-foreground">{description}</span>
      </div>
    </SelectItem>
  );
};

const OnceItem = ({ isVisible }: { isVisible: boolean }) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <FrequencyItem
        value="once"
        label={t('recurring.once')}
        description={t('recurring.onceDescription')}
      />
    );
  } else {
    return null;
  }
};

type ScheduleFieldProps = {
  form: UseFormReturn<RecurringExpenseFormData>;
  isVisible: boolean;
};

const IntervalField = ({ form, isVisible }: ScheduleFieldProps) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <FormField
        control={form.control}
        name="interval_count"
        render={({ field }) => (
          <FormItem>
            <Label>{t('recurring.repeatsEvery')}</Label>
            <Select
              onValueChange={(value) => field.onChange(Number(value))}
              value={(field.value ?? 1).toString()}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {INTERVALS.map((count) => (
                  <SelectItem key={count} value={count.toString()}>
                    {t('recurring.years', { count })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormItem>
        )}
      />
    );
  } else {
    return null;
  }
};

const EndDateField = ({ form, isVisible }: ScheduleFieldProps) => {
  const { t } = useTranslation();
  const isEndDateDisabled = (date: Date) => date < form.getValues('start_date');

  if (isVisible) {
    return (
      <FormField
        control={form.control}
        name="end_date"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <Label>{t('recurring.endDateLabel')}</Label>
            <DatePickerField
              className="h-auto min-h-10 px-3 whitespace-normal"
              value={field.value}
              onChange={field.onChange}
              placeholder={t('recurring.noEndDate')}
              disabled={isEndDateDisabled}
            />
            <FormMessage />
          </FormItem>
        )}
      />
    );
  } else {
    return null;
  }
};
