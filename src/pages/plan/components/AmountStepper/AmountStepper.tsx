import Minus from 'lucide-react/dist/esm/icons/minus';
import Plus from 'lucide-react/dist/esm/icons/plus';
import { useTranslation } from 'react-i18next';
import { getCurrencyDecimals, getCurrencySymbol } from '@/constants/currencies';
import { formatCurrencyInput, parseCurrencyInput } from '@/constants/utils';
import { wholeInput } from '@/pages/plan/utils/wholeInput';

type AmountStepperProps = {
  value: string;
  currency: string;
  onChange: (value: string) => void;
};

const AmountStepper = ({ value, currency, onChange }: AmountStepperProps) => {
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

export default AmountStepper;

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
