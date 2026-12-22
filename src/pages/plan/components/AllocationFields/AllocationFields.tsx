import { useTranslation } from 'react-i18next';
import type { UseFormReturn } from 'react-hook-form';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import { useDataConfig } from '@/common/contexts/DataContext';
import { CurrencyInput } from '@/common/ui/currency-input';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/common/ui/form';
import { Input } from '@/common/ui/input';
import type { AllocationFormData } from '@/pages/plan/allocationValidations';
import ChoiceChips from '@/pages/plan/components/ChoiceChips/ChoiceChips';
import PeriodToggle from '@/pages/plan/components/PeriodToggle/PeriodToggle';
import { ICON_CHOICES, KIND_ICONS } from '@/pages/plan/utils/allocationKinds';
import { kindsBeside } from '@/pages/plan/utils/planGroups';
import type { AllocationKind } from '@/types/BudgetPlan';

type AllocationFieldsProps = {
  form: UseFormReturn<AllocationFormData>;
  kind: AllocationKind;
};

const AllocationFields = ({ form, kind }: AllocationFieldsProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();

  // The icon follows the kind until the user picks one of their own.
  const handleKind = (next: AllocationKind) => {
    if (KIND_ICONS[kind] === form.getValues('icon')) {
      form.setValue('icon', KIND_ICONS[next]);
    }
    form.setValue('kind', next, { shouldDirty: true, shouldValidate: true });
  };

  return (
    <>
      <KindChips kind={kind} onChange={handleKind} />
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('fullPlan.form.name')}</FormLabel>
            <FormControl>
              <Input autoComplete="off" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="icon"
        render={({ field }) => (
          <IconPicker value={field.value} onChange={field.onChange} />
        )}
      />
      <FormField
        control={form.control}
        name="amount"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('fullPlan.form.amount')}</FormLabel>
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
      <CadenceField form={form} isVisible={'flexible' === kind} />
    </>
  );
};

export default AllocationFields;

// Spending has one kind only, so there is nothing to choose.
const KindChips = ({
  kind,
  onChange,
}: {
  kind: AllocationKind;
  onChange: (kind: AllocationKind) => void;
}) => {
  const { t } = useTranslation();
  const kinds = kindsBeside(kind);

  if (1 < kinds.length) {
    return (
      <ChoiceChips
        label={t('fullPlan.form.kind')}
        options={kinds.map((id) => ({ id, name: t(`fullPlan.kinds.${id}`) }))}
        selected={[kind]}
        onToggle={(id) => onChange(id as AllocationKind)}
      />
    );
  } else {
    return null;
  }
};

const IconPicker = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (icon: string) => void;
}) => {
  const { t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t('fullPlan.form.icon')}
      className="flex flex-wrap gap-2"
    >
      {ICON_CHOICES.map((icon) => (
        <button
          key={icon}
          type="button"
          aria-label={icon}
          aria-pressed={value === icon}
          data-active={value === icon}
          onClick={() => onChange(icon)}
          className="object-tile flex size-11 items-center justify-center rounded-[32%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[active=true]:ring-2 data-[active=true]:ring-primary"
        >
          <Emoji3D emoji={icon} className="size-7" />
        </button>
      ))}
    </div>
  );
};

const CadenceField = ({
  form,
  isVisible,
}: AllocationFieldsPropsWithout<'kind'> & { isVisible: boolean }) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <FormField
        control={form.control}
        name="cadence"
        render={({ field }) => (
          <PeriodToggle
            label={t('fullPlan.form.cadence')}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
    );
  } else {
    return null;
  }
};

type AllocationFieldsPropsWithout<Key extends keyof AllocationFieldsProps> =
  Omit<AllocationFieldsProps, Key>;
