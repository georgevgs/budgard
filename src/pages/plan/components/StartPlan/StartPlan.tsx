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
import PlanSteps from '@/pages/plan/components/PlanSteps/PlanSteps';
import SavingsStep from '@/pages/plan/components/SavingsStep/SavingsStep';
import { usePlanDraft } from '@/pages/plan/hooks/usePlanDraft';

type StartPlanProps = { now: Date };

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

  return (
    <PlanSteps
      month={draft.month}
      format={format}
      income={
        <IncomeStep
          isMissing={draft.isIncomeMissing}
          typed={typedIncome}
          incomes={draft.month.incomes}
          total={draft.income}
          currency={currency}
          format={format}
          onType={setTypedIncome}
        />
      }
      bills={
        <BillsStep
          bills={draft.bills}
          left={draft.leftAfterBills}
          currency={currency}
          format={format}
        />
      }
      savings={
        <SavingsStep
          value={draft.savings}
          income={draft.income}
          left={draft.month.toSpend.total}
          usual={draft.usual}
          currency={currency}
          format={format}
          onChange={setTypedSavings}
        />
      }
      savingsNote={t('fullPlan.start.savingsNote')}
      resultNote={t('fullPlan.start.resultNote')}
      isIncomeEmpty={0 === draft.income}
      isSavingsValid={draft.isSavingsValid}
      isBusy={isStarting}
      leave={{
        label: t('fullPlan.start.keep'),
        isDisabled: false,
        onSelect: () =>
          void navigate('/plan', { replace: true, viewTransition: true }),
      }}
      finish={{
        label: t('fullPlan.start.use'),
        isDisabled: isStarting,
        onSelect: () => void start(),
      }}
    />
  );
};

export default StartPlan;
