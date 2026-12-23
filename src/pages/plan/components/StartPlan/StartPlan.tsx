import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useDataConfig } from '@/common/contexts/DataContext';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import { useRecurringIncomeOps } from '@/common/hooks/dataOps/useRecurringIncomeOps';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import { useProGate } from '@/common/hooks/useProGate';
import BillsStep from '@/pages/plan/components/BillsStep/BillsStep';
import IncomeStep from '@/pages/plan/components/IncomeStep/IncomeStep';
import MonthSum from '@/pages/plan/components/MonthSum/MonthSum';
import SavingsStep from '@/pages/plan/components/SavingsStep/SavingsStep';
import StartStep from '@/pages/plan/components/StartStep/StartStep';
import { usePlanDraft } from '@/pages/plan/hooks/usePlanDraft';

type StartPlanProps = { now: Date };

type Step = 'income' | 'bills' | 'savings' | 'result';

// The plan's one sum, asked a line at a time, so whoever finishes it knows
// how it works. The plan is not written until it is used, and only that button
// asks for Pro.
const StartPlan = ({ now }: StartPlanProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { defaultCurrency: currency } = useDataConfig();
  const { handlePlanStart } = usePlanOps();
  const { handleRecurringIncomeSubmit } = useRecurringIncomeOps();
  const { allow } = useProGate();
  const format = usePlanFormat(currency);
  const [step, setStep] = useState<Step>('income');
  const [typedIncome, setTypedIncome] = useState('');
  const [typedSavings, setTypedSavings] = useState<string | null>(null);
  const [isStarting, setStarting] = useState(false);

  const draft = usePlanDraft({ now, typedIncome, typedSavings });

  const start = async () => {
    if (allow('fullPlan')) {
      setStarting(true);
      try {
        if (draft.isIncomeMissing) {
          await handleRecurringIncomeSubmit(draft.salary);
        }
        await handlePlanStart(currency, draft.starter);
      } catch {
        // The runner already showed the error with its retry.
      }
      setStarting(false);
    }
  };
  const goTo = (label: string, target: Step, isDisabled = false) => ({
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
        next={goTo(t('fullPlan.start.next'), 'bills', 0 === draft.income)}
        back={{
          label: t('fullPlan.start.keep'),
          isDisabled: false,
          onSelect: () =>
            void navigate('/plan', { replace: true, viewTransition: true }),
        }}
      >
        <IncomeStep
          isMissing={draft.isIncomeMissing}
          typed={typedIncome}
          incomes={draft.month.incomes}
          total={draft.income}
          currency={currency}
          format={format}
          onType={setTypedIncome}
        />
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
        <BillsStep
          bills={draft.bills}
          left={draft.leftAfterBills}
          currency={currency}
          format={format}
        />
      </StartStep>
    );
  } else if ('savings' === step) {
    return (
      <StartStep
        key={step}
        number={3}
        title={t('fullPlan.start.savingsTitle')}
        note={t('fullPlan.start.savingsNote')}
        next={goTo(
          t('fullPlan.start.next'),
          'result',
          false === draft.isSavingsValid,
        )}
        back={goTo(t('common.back'), 'bills')}
      >
        <SavingsStep
          value={draft.savings}
          income={draft.income}
          left={draft.month.toSpend.total}
          usual={draft.usual}
          currency={currency}
          format={format}
          onChange={setTypedSavings}
        />
      </StartStep>
    );
  } else {
    return (
      <StartStep
        key={step}
        number={4}
        title={t('fullPlan.start.resultTitle')}
        note={t('fullPlan.start.resultNote')}
        next={{
          label: t('fullPlan.start.use'),
          isDisabled: isStarting,
          onSelect: () => void start(),
        }}
        back={goTo(t('common.back'), 'savings', isStarting)}
      >
        <MonthSum month={draft.month} format={format} onEdit={setStep} />
      </StartStep>
    );
  }
};

export default StartPlan;
