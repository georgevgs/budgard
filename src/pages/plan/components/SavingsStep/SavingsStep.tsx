import { useTranslation } from 'react-i18next';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { fromMinorUnits } from '@/constants/money';
import AmountStepper from '@/pages/plan/components/AmountStepper/AmountStepper';
import StepTotal from '@/pages/plan/components/StepTotal/StepTotal';
import { wholeInput } from '@/pages/plan/utils/wholeInput';

type SavingsStepProps = {
  value: string;
  income: number;
  /** What the bills and this amount leave of the income. */
  left: number;
  /** What an ordinary month costs besides the bills, 0 when not known. */
  usual: number;
  currency: string;
  format: PlanFormat;
  onChange: (value: string) => void;
};

const SHARES = [5, 10, 20];

const SavingsStep = ({
  value,
  income,
  left,
  usual,
  currency,
  format,
  onChange,
}: SavingsStepProps) => {
  const { t } = useTranslation();
  const inputFor = (share: number) =>
    wholeInput(
      Math.round(fromMinorUnits((income * share) / 100, currency)),
      currency,
    );

  return (
    <>
      <div className="-mt-6">
        <AmountStepper value={value} currency={currency} onChange={onChange} />
      </div>
      <div
        role="group"
        aria-label={t('fullPlan.start.shares')}
        className="mt-5 flex flex-wrap justify-center gap-2"
      >
        {SHARES.map((share) => (
          <button
            key={share}
            type="button"
            aria-pressed={inputFor(share) === value}
            onClick={() => onChange(inputFor(share))}
            className="min-h-11 rounded-[1.375rem] bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {t('fullPlan.start.share', { share })}
          </button>
        ))}
      </div>
      <Result left={left} format={format} />
      <Usual isVisible={0 < usual} amount={format(usual)} />
    </>
  );
};

export default SavingsStep;

const Result = ({ left, format }: { left: number; format: PlanFormat }) => {
  const { t } = useTranslation();

  if (0 > left) {
    return <StepTotal label={t('fullPlan.sum.over')} amount={format(-left)} />;
  } else {
    return (
      <StepTotal
        label={t('fullPlan.start.leftToSpend')}
        amount={format(left)}
      />
    );
  }
};

const Usual = ({
  isVisible,
  amount,
}: {
  isVisible: boolean;
  amount: string;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <p className="mt-1.5 text-xs text-muted-foreground">
        {t('fullPlan.start.usual', { amount })}
      </p>
    );
  } else {
    return null;
  }
};
