import { useTranslation } from 'react-i18next';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { Input } from '@/common/ui/input';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/common/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/ui/select';
import type { PlanLedger } from '@/constants/budgetPlan';
import { billsPerMonth } from '@/constants/planBills';
import { fromMinorUnits } from '@/constants/money';
import { amountToInput } from '@/constants/utils';
import {
  NEW_SOURCE,
  NO_SOURCE,
  type AllocationFormData,
} from '@/pages/plan/allocationValidations';
import ChoiceChips from '@/pages/plan/components/ChoiceChips/ChoiceChips';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';

type AllocationLinksProps = {
  form: UseFormReturn<AllocationFormData>;
  ledger: PlanLedger;
};

// Which bills and categories draw from the allocation, and where its money
// sits. Picking bills offers the amount that covers them.
const AllocationLinks = ({ form, ledger }: AllocationLinksProps) => {
  const { t } = useTranslation();
  const [billIds, categoryIds, source, amount] = useWatch({
    control: form.control,
    name: ['billIds', 'categoryIds', 'source', 'amount'],
  });
  const format = usePlanFormat(ledger.plan.currency);
  const bills = ledger.recurringExpenses.filter((bill) => bill.active);
  const share = billsPerMonth(
    bills.filter((bill) => billIds.includes(bill.id)),
    ledger.plan.currency,
  );
  const shareInput = amountToInput(
    fromMinorUnits(share, ledger.plan.currency),
    ledger.plan.currency,
  );

  const canUseShare = 0 < share && shareInput !== amount;

  const toggle = (name: 'billIds' | 'categoryIds', id: string) => {
    form.setValue(name, toggled(form.getValues(name), id), {
      shouldDirty: true,
    });
  };

  return (
    <>
      <Chips
        label={t('fullPlan.form.bills')}
        options={bills.map((bill) => ({ id: bill.id, name: bill.description }))}
        selected={billIds}
        onToggle={(id) => toggle('billIds', id)}
      />
      <UseShare
        isVisible={canUseShare}
        label={t('fullPlan.form.useShare', { amount: format(share) })}
        onUse={() =>
          form.setValue('amount', shareInput, {
            shouldDirty: true,
            shouldValidate: true,
          })
        }
      />
      <Chips
        label={t('fullPlan.form.categories')}
        options={ledger.categories.filter(
          (category) => 'income' !== category.type,
        )}
        selected={categoryIds}
        onToggle={(id) => toggle('categoryIds', id)}
      />
      <FormField
        control={form.control}
        name="source"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('fullPlan.form.source')}</FormLabel>
            <Select onValueChange={field.onChange} value={field.value}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value={NO_SOURCE}>
                  {t('fullPlan.form.noSource')}
                </SelectItem>
                {ledger.sources.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
                <SelectItem value={NEW_SOURCE}>
                  {t('fullPlan.form.newSource')}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormItem>
        )}
      />
      <NewSourceField form={form} isVisible={NEW_SOURCE === source} />
    </>
  );
};

export default AllocationLinks;

const Chips = (props: {
  label: string;
  options: { id: string; name: string }[];
  selected: string[];
  onToggle: (id: string) => void;
}) => {
  if (0 < props.options.length) {
    return <ChoiceChips {...props} />;
  } else {
    return null;
  }
};

const UseShare = ({
  isVisible,
  label,
  onUse,
}: {
  isVisible: boolean;
  label: string;
  onUse: () => void;
}) => {
  if (isVisible) {
    return (
      <button
        type="button"
        onClick={onUse}
        className="min-h-11 rounded-[1.375rem] text-left text-sm font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {label}
      </button>
    );
  } else {
    return null;
  }
};

const NewSourceField = ({
  form,
  isVisible,
}: {
  form: UseFormReturn<AllocationFormData>;
  isVisible: boolean;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <FormField
        control={form.control}
        name="newSource"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('fullPlan.form.newSourceName')}</FormLabel>
            <FormControl>
              <Input autoComplete="off" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    );
  } else {
    return null;
  }
};

const toggled = (ids: string[], id: string): string[] => {
  if (ids.includes(id)) {
    return ids.filter((item) => item !== id);
  } else {
    return [...ids, id];
  }
};
