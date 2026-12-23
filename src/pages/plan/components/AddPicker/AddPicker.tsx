import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import { useTranslation } from 'react-i18next';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import { useAllocationOps } from '@/common/hooks/dataOps/useAllocationOps';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { usePlanFormat, type PlanFormat } from '@/common/hooks/usePlanFormat';
import { Button } from '@/common/ui/button';
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';
import type { PlanLedger, PlanMonth } from '@/constants/budgetPlan';
import type { TranslateFunction } from '@/constants/translate';
import type { AllocationFormData } from '@/pages/plan/allocationValidations';
import SheetFrame from '@/pages/plan/components/SheetFrame/SheetFrame';
import {
  initialValues,
  toAllocationSave,
} from '@/pages/plan/utils/allocationForm';
import { formatDay } from '@/pages/plan/utils/formatDay';
import { kindToAdd, type PlanGroupId } from '@/pages/plan/utils/planGroups';
import { SHEET_BUTTON } from '@/pages/plan/utils/sheetButton';
import { toSpendText } from '@/pages/plan/utils/toSpendText';
import {
  listSuggestions,
  type Suggestion,
} from '@/pages/plan/utils/suggestions';

type AddPickerProps = {
  group: PlanGroupId;
  ledger: PlanLedger;
  month: PlanMonth;
  now: Date;
  /** Opens the whole form, for what only the user knows. */
  onAsk: (values: AllocationFormData) => void;
  onClose: () => void;
};

// A row with an amount is added at once, a row with a chevron asks first.
const AddPicker = ({
  group,
  ledger,
  month,
  now,
  onAsk,
  onClose,
}: AddPickerProps) => {
  const { t } = useTranslation();
  const format = usePlanFormat(ledger.plan.currency);
  const { handleAllocationSave } = useAllocationOps();
  const suggestions = listSuggestions(group, ledger, now, t);

  const choose = (suggestion: Suggestion) => {
    if (null === suggestion.amount) {
      onAsk(suggestion.values);
    } else {
      void handleAllocationSave(
        toAllocationSave(suggestion.values, null, ledger),
      ).catch(() => undefined);
      onClose();
    }
  };

  return (
    <SheetFrame
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className={SHEET_BUTTON}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => onAsk(initialValues(null, ledger, kindToAdd(group)))}
            className={SHEET_BUTTON}
          >
            {t('fullPlan.addSheet.other')}
          </Button>
        </>
      }
    >
      <DialogHeader className="pt-2 sm:pr-10" data-draggable-area>
        <DialogTitle className="text-xl">
          {t(`fullPlan.groups.${group}.add`)}
        </DialogTitle>
        <DialogDescription>
          {toSpendText(kindToAdd(group), month.toSpend.total, format, t)}
        </DialogDescription>
      </DialogHeader>
      <SuggestionList
        suggestions={suggestions}
        emptyText={t(`fullPlan.addSheet.covered.${coverKey(group)}`)}
        now={now}
        format={format}
        onChoose={choose}
      />
    </SheetFrame>
  );
};

export default AddPicker;

// Savings always has something to offer, so only two groups run out.
const coverKey = (group: PlanGroupId): 'spending' | 'bills' => {
  if ('bills' === group) {
    return 'bills';
  } else {
    return 'spending';
  }
};

const SuggestionList = ({
  suggestions,
  emptyText,
  now,
  format,
  onChoose,
}: {
  suggestions: Suggestion[];
  emptyText: string;
  now: Date;
  format: PlanFormat;
  onChoose: (suggestion: Suggestion) => void;
}) => {
  if (0 < suggestions.length) {
    return (
      <ul className="-mx-4 mt-3">
        {suggestions.map((suggestion) => (
          <SuggestionRow
            key={suggestion.id}
            suggestion={suggestion}
            now={now}
            format={format}
            onChoose={() => onChoose(suggestion)}
          />
        ))}
      </ul>
    );
  } else {
    return (
      <p className="mt-5 text-center text-sm text-muted-foreground">
        {emptyText}
      </p>
    );
  }
};

const SuggestionRow = ({
  suggestion,
  now,
  format,
  onChoose,
}: {
  suggestion: Suggestion;
  now: Date;
  format: PlanFormat;
  onChoose: () => void;
}) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();

  return (
    <li>
      <button
        type="button"
        onClick={onChoose}
        className="group flex min-h-16 w-full items-center gap-3.5 rounded-[1.125rem] px-4 py-2.5 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <ObjectTile emoji={suggestion.values.icon} />
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
          <span className="min-w-0 flex-[1_1_7rem]">
            <span className="block text-[0.9375rem] font-semibold">
              {suggestion.values.name}
            </span>
            <span className="block text-xs text-muted-foreground">
              {describeBasis(suggestion.basis, format, t, (date) =>
                formatDay(date, now, dateLocale),
              )}
            </span>
          </span>
          <SuggestionEnd amount={suggestion.amount} format={format} />
        </span>
      </button>
    </li>
  );
};

const SuggestionEnd = ({
  amount,
  format,
}: {
  amount: number | null;
  format: PlanFormat;
}) => {
  const { t } = useTranslation();

  if (null === amount) {
    return (
      <ChevronRight
        className="ml-auto size-4 shrink-0 text-muted-foreground/70"
        aria-hidden="true"
      />
    );
  } else {
    return (
      <span className="ml-auto max-w-full text-right text-sm font-[650] tabular-nums">
        {t('fullPlan.row.monthly', { amount: format(amount) })}
      </span>
    );
  }
};

const describeBasis = (
  basis: Suggestion['basis'],
  format: PlanFormat,
  t: TranslateFunction,
  toDay: (date: Date) => string,
): string => {
  if ('bill' === basis.kind) {
    return t('fullPlan.addSheet.bill', {
      amount: format(basis.amount),
      date: toDay(basis.date),
    });
  } else {
    return t(`fullPlan.addSheet.${basis.kind}Note`);
  }
};
