import { useTranslation } from 'react-i18next';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import StepTotal from '@/pages/plan/components/StepTotal/StepTotal';

type LeftToSpendProps = {
  left: number;
  /** What an ordinary month costs besides the bills, 0 when not known. */
  usual: number;
  format: PlanFormat;
};

const LeftToSpend = ({ left, usual, format }: LeftToSpendProps) => {
  return (
    <>
      <Result left={left} format={format} />
      <Usual isVisible={0 < usual} amount={format(usual)} />
    </>
  );
};

export default LeftToSpend;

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
