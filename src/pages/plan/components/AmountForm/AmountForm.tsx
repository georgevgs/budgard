import { zodResolver } from '@hookform/resolvers/zod';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Minus from 'lucide-react/dist/esm/icons/minus';
import Plus from 'lucide-react/dist/esm/icons/plus';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import { useAllocationOps } from '@/common/hooks/dataOps/useAllocationOps';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { useDialogDirty } from '@/common/hooks/useDialogDirty';
import { usePlanFormat, type PlanFormat } from '@/common/hooks/usePlanFormat';
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';
import type { PlanLedger, PlanMonth } from '@/constants/budgetPlan';
import { getCurrencyDecimals, getCurrencySymbol } from '@/constants/currencies';
import { fromMinorUnits, toMinorUnits } from '@/constants/money';
import {
  amountToInput,
  formatCurrencyInput,
  parseCurrencyInput,
} from '@/constants/utils';
import {
  amountSchema,
  type AmountFormData,
} from '@/pages/plan/allocationValidations';
import IncomeBar from '@/pages/plan/components/IncomeBar/IncomeBar';
import SaveFooter from '@/pages/plan/components/SaveFooter/SaveFooter';
import SheetFrame from '@/pages/plan/components/SheetFrame/SheetFrame';
import { toAmountSave } from '@/pages/plan/utils/allocationForm';
import { KIND_ICONS } from '@/pages/plan/utils/allocationKinds';
import {
  amountHintOrNull,
  type AmountHint,
} from '@/pages/plan/utils/amountHint';
import { formatDay } from '@/pages/plan/utils/formatDay';
import { freeText } from '@/pages/plan/utils/freeText';
import { listGroups, withAmount } from '@/pages/plan/utils/planGroups';
import type { PlanAllocation } from '@/types/BudgetPlan';

type AmountFormProps = {
  allocation: PlanAllocation;
  ledger: PlanLedger;
  month: PlanMonth;
  now: Date;
  /** Leaves for the whole form, with the amount typed so far. */
  onDetails: (amount: string, isChanged: boolean) => void;
  onClose: () => void;
};

// One number, and what stays free while it changes.
const AmountForm = ({
  allocation,
  ledger,
  month,
  now,
  onDetails,
  onClose,
}: AmountFormProps) => {
  const { t } = useTranslation();
  const { currency } = ledger.plan;
  const format = usePlanFormat(currency);
  const { handleAllocationSave } = useAllocationOps();
  const toInput = (minor: number) =>
    wholeInput(fromMinorUnits(minor, currency), currency);
  const form = useForm<AmountFormData>({
    resolver: zodResolver(amountSchema),
    mode: 'onChange',
    defaultValues: { amount: toInput(allocation.amount_minor) },
  });
  const input = useWatch({ control: form.control, name: 'amount' });
  const amount = toMinorUnits(parseCurrencyInput(input), currency);
  const preview = withAmount(month, allocation, amount);
  const setAmount = (value: string) =>
    form.setValue('amount', value, { shouldDirty: true, shouldValidate: true });

  useDialogDirty(form.formState.isDirty);

  const submit = form.handleSubmit((values) => {
    void handleAllocationSave(
      toAmountSave(
        allocation,
        toMinorUnits(parseCurrencyInput(values.amount), currency),
        ledger,
      ),
    ).catch(() => undefined);
    onClose();
  });

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <SheetFrame
        footer={
          <SaveFooter
            isDisabled={
              form.formState.isSubmitting ||
              form.formState.isSubmitSuccessful ||
              false === form.formState.isValid
            }
            onCancel={onClose}
          />
        }
      >
        <DialogHeader
          className="flex-row flex-wrap items-center gap-x-3 space-y-0 pt-2 text-left sm:pr-10"
          data-draggable-area
        >
          <ObjectTile emoji={allocation.icon ?? KIND_ICONS[allocation.kind]} />
          <DialogTitle className="min-w-0 flex-[1_1_7rem] text-xl">
            {allocation.name}
          </DialogTitle>
          <DialogDescription className="ml-auto">
            {t(`fullPlan.amount.${allocation.cadence}`)}
          </DialogDescription>
        </DialogHeader>
        <AmountStepper value={input} currency={currency} onChange={setAmount} />
        <div className="mt-6">
          <IncomeBar groups={listGroups(preview)} free={preview.unallocated} />
          <p
            aria-live="polite"
            className="mt-2.5 text-center text-sm text-muted-foreground"
          >
            {freeText(preview.unallocated, format, t)}
          </p>
        </div>
        <HintButton
          hint={hintForOrNull(allocation, amount, ledger, month, now)}
          now={now}
          format={format}
          onUse={(minor) => setAmount(toInput(minor))}
        />
        <button
          type="button"
          onClick={() => onDetails(input, form.formState.isDirty)}
          className="mt-1 flex min-h-12 w-full items-center justify-between gap-3 rounded-[1.125rem] px-4 py-2 text-left text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('fullPlan.amount.details')}
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </SheetFrame>
    </form>
  );
};

export default AmountForm;

const STEP = 10;
const STEP_WITHOUT_CENTS = 1000;

const stepFor = (currency: string): number => {
  if (0 === getCurrencyDecimals(currency)) {
    return STEP_WITHOUT_CENTS;
  } else {
    return STEP;
  }
};

const STEP_BUTTON =
  'flex size-[56px] shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground transition-colors hover:bg-accent disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const shownOrZero = (value: string): string => {
  if ('' === value) {
    return '0';
  } else {
    return value;
  }
};

// A digit is about 0.62 of the size wide, so a long amount shrinks to fit
// between the buttons instead of being cut.
const figureSize = (value: string): string =>
  `min(2.75rem, ${(100 / ((shownOrZero(value).length + 1) * 0.62)).toFixed(1)}cqw)`;

const WHOLE_AMOUNT = /[.,]00$/;

const wholeInput = (amount: number, currency: string): string =>
  amountToInput(amount, currency).replace(WHOLE_AMOUNT, '');

const AmountStepper = ({
  value,
  currency,
  onChange,
}: {
  value: string;
  currency: string;
  onChange: (value: string) => void;
}) => {
  const { t } = useTranslation();
  const amount = parseCurrencyInput(value);
  const step = stepFor(currency);
  const stepText = `${step.toString()}${getCurrencySymbol(currency)}`;
  const move = (by: number) =>
    onChange(wholeInput(Math.max(amount + by, 0), currency));

  return (
    <div className="mt-6 flex items-center justify-between gap-2">
      <button
        type="button"
        aria-label={t('fullPlan.amount.less', { amount: stepText })}
        disabled={0 === amount}
        onClick={() => move(-step)}
        className={STEP_BUTTON}
      >
        <Minus className="size-[22px]" aria-hidden="true" />
      </button>
      <div className="@container min-w-0 flex-1">
        <label
          style={{ fontSize: figureSize(value) }}
          className="flex items-baseline justify-center type-figure-xl"
        >
          <span className="relative">
            <span aria-hidden="true" className="invisible whitespace-pre">
              {shownOrZero(value)}
            </span>
            <input
              aria-label={t('fullPlan.form.amount')}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={value}
              placeholder="0"
              onChange={(event) =>
                onChange(formatCurrencyInput(event.target.value))
              }
              className="absolute -inset-x-1 inset-y-0 rounded-lg bg-transparent px-1 text-center outline-none [font:inherit] [letter-spacing:inherit] placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </span>
          <span aria-hidden="true">{getCurrencySymbol(currency)}</span>
        </label>
      </div>
      <button
        type="button"
        aria-label={t('fullPlan.amount.more', { amount: stepText })}
        onClick={() => move(step)}
        className={STEP_BUTTON}
      >
        <Plus className="size-[22px]" aria-hidden="true" />
      </button>
    </div>
  );
};

// Nothing to suggest once the amount is already the suggested one.
const hintForOrNull = (
  allocation: PlanAllocation,
  amount: number,
  ledger: PlanLedger,
  month: PlanMonth,
  now: Date,
): AmountHint | null => {
  const item = month.allocations.find(
    (candidate) => allocation.id === candidate.allocation.id,
  );
  if (undefined === item) {
    return null;
  } else {
    const hint = amountHintOrNull(item, ledger, now);
    if (null !== hint && amount !== hint.amount) {
      return hint;
    } else {
      return null;
    }
  }
};

const HintButton = ({
  hint,
  now,
  format,
  onUse,
}: {
  hint: AmountHint | null;
  now: Date;
  format: PlanFormat;
  onUse: (minor: number) => void;
}) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();

  if (null === hint) {
    return null;
  } else {
    return (
      <button
        type="button"
        onClick={() => onUse(hint.amount)}
        className="mt-4 flex min-h-13 w-full flex-wrap items-center gap-x-3 gap-y-0.5 rounded-[1.125rem] bg-secondary px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-[1_1_8rem] text-secondary-foreground">
          {describeHint(hint, t, (date) => formatDay(date, now, dateLocale))}
        </span>
        <span className="ml-auto font-[650] tabular-nums">
          {t('fullPlan.amount.use', { amount: format(hint.amount) })}
        </span>
      </button>
    );
  }
};

const describeHint = (
  hint: AmountHint,
  t: ReturnType<typeof useTranslation>['t'],
  toDay: (date: Date) => string,
): string => {
  if ('needed' === hint.kind) {
    return t('fullPlan.amount.needed', { date: toDay(hint.date) });
  } else if ('bills' === hint.kind) {
    return t('fullPlan.amount.bills', { count: hint.count });
  } else {
    return t('fullPlan.amount.average');
  }
};
