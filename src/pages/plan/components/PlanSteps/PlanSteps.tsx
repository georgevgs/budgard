import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import type { PlanMonth } from '@/constants/budgetPlan';
import MonthSum, {
  type SumLine,
} from '@/pages/plan/components/MonthSum/MonthSum';
import StartStep, {
  type StartAction,
} from '@/pages/plan/components/StartStep/StartStep';

type PlanStepsProps = {
  month: PlanMonth;
  format: PlanFormat;
  income: ReactNode;
  bills: ReactNode;
  savings: ReactNode;
  savingsNote: string;
  resultNote: string;
  isIncomeEmpty: boolean;
  isSavingsValid: boolean;
  isBusy: boolean;
  leave: StartAction;
  finish: StartAction;
};

type Step = SumLine | 'result';

// The plan's questions in order, then their sum. A line of the sum leads back
// to its question.
const PlanSteps = ({
  month,
  format,
  income,
  bills,
  savings,
  savingsNote,
  resultNote,
  isIncomeEmpty,
  isSavingsValid,
  isBusy,
  leave,
  finish,
}: PlanStepsProps) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>('income');

  const goTo = (
    label: string,
    target: Step,
    isDisabled = false,
  ): StartAction => ({
    label,
    isDisabled,
    onSelect: () => setStep(target),
  });

  if ('income' === step) {
    return (
      <StartStep
        key={step}
        number={1}
        title={t('fullPlan.start.incomeTitle')}
        note={t('fullPlan.start.incomeNote')}
        next={goTo(t('fullPlan.start.next'), 'bills', isIncomeEmpty)}
        back={leave}
      >
        {income}
      </StartStep>
    );
  } else if ('bills' === step) {
    return (
      <StartStep
        key={step}
        number={2}
        title={t('fullPlan.start.billsTitle')}
        note={t('fullPlan.start.billsNote')}
        next={goTo(t('fullPlan.start.next'), 'savings')}
        back={goTo(t('common.back'), 'income')}
      >
        {bills}
      </StartStep>
    );
  } else if ('savings' === step) {
    return (
      <StartStep
        key={step}
        number={3}
        title={t('fullPlan.start.savingsTitle')}
        note={savingsNote}
        next={goTo(
          t('fullPlan.start.next'),
          'result',
          false === isSavingsValid,
        )}
        back={goTo(t('common.back'), 'bills')}
      >
        {savings}
      </StartStep>
    );
  } else {
    return (
      <StartStep
        key={step}
        number={4}
        title={t('fullPlan.start.resultTitle')}
        note={resultNote}
        next={finish}
        back={goTo(t('common.back'), 'savings', isBusy)}
      >
        <MonthSum month={month} format={format} onEdit={setStep} />
      </StartStep>
    );
  }
};

export default PlanSteps;
