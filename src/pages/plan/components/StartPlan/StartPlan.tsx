import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  useCategoriesData,
  useDataConfig,
  useExpensesData,
  useIncomesData,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import { useRecurringIncomeOps } from '@/common/hooks/dataOps/useRecurringIncomeOps';
import { usePlanFormat, type PlanFormat } from '@/common/hooks/usePlanFormat';
import { useProGate } from '@/common/hooks/useProGate';
import { Button } from '@/common/ui/button';
import { CurrencyInput } from '@/common/ui/currency-input';
import { Label } from '@/common/ui/label';
import type { PlanMonth } from '@/constants/budgetPlan';
import type { TranslateFunction } from '@/constants/translate';
import { cn, parseCurrencyInput } from '@/constants/utils';
import { amountSchema } from '@/pages/plan/allocationValidations';
import IncomeBar from '@/pages/plan/components/IncomeBar/IncomeBar';
import { listParts, PART_FILLS } from '@/pages/plan/utils/incomeParts';
import { listGroups, type PlanGroupId } from '@/pages/plan/utils/planGroups';
import {
  buildPlanPreview,
  salaryDraft,
  type PlanPreview,
} from '@/pages/plan/utils/planPreview';
import { isOccasional } from '@/pages/plan/utils/starterPlan';
import type { RecurringExpense } from '@/types/RecurringExpense';

type StartPlanProps = { now: Date };

// The plan before it exists. Nothing is written until it is used, and only
// that button asks for Pro.
const StartPlan = ({ now }: StartPlanProps) => {
  const { t } = useTranslation();
  const config = useDataConfig();
  const expenses = useExpensesData();
  const incomes = useIncomesData();
  const { categories } = useCategoriesData();
  const { recurringExpenses, recurringIncomes } = useRecurringData();
  const { handlePlanStart } = usePlanOps();
  const { handleRecurringIncomeSubmit } = useRecurringIncomeOps();
  const { allow } = useProGate();
  const format = usePlanFormat(config.defaultCurrency);
  const [typed, setTyped] = useState('');
  const [isStarting, setStarting] = useState(false);
  const previewWith = (added: RecurringExpense[]) =>
    buildPlanPreview({
      rows: {
        expenses,
        incomes,
        recurringExpenses,
        recurringIncomes: [...recurringIncomes, ...added],
        categories,
      },
      monthlyBudget: config.monthlyBudget,
      savingsPct: config.defaultSavingsPct,
      currency: config.defaultCurrency,
      now,
      t,
    });
  const known = previewWith([]);
  const isIncomeMissing =
    0 === known.month.incomes.length &&
    false === recurringIncomes.some((income) => income.active);
  const salary = salaryDraft(salaryAmount(typed), now, t);
  const preview = previewWith(asSchedules(salary, isIncomeMissing));

  const start = async () => {
    if (allow('fullPlan')) {
      setStarting(true);
      try {
        if (isIncomeMissing) {
          await handleRecurringIncomeSubmit(salary);
        }
        await handlePlanStart(config.defaultCurrency, preview.starter);
      } catch {
        // The runner already showed the error with its retry.
      }
      setStarting(false);
    }
  };

  return (
    <>
      <p className="mt-3 text-sm text-muted-foreground">
        {t('fullPlan.start.lead')}
      </p>
      <section className="surface-card mt-6 rounded-[2rem] p-6">
        <IncomeLead
          isMissing={isIncomeMissing}
          typed={typed}
          currency={config.defaultCurrency}
          month={preview.month}
          format={format}
          onType={setTyped}
        />
        <div className="mt-5">
          <IncomeBar
            groups={listGroups(preview.month)}
            free={preview.month.unallocated}
          />
        </div>
        <PreviewParts
          preview={preview}
          bills={recurringExpenses.filter((bill) => bill.active)}
          savingsPct={config.defaultSavingsPct}
          format={format}
        />
      </section>
      <Button
        type="button"
        disabled={isStarting || (isIncomeMissing && 0 === salary.amount)}
        onClick={() => void start()}
        className={cn(ACTION, 'mt-6')}
      >
        {t('fullPlan.start.use')}
      </Button>
      <Button asChild variant="ghost" className={cn(ACTION, 'mt-1')}>
        <Link to="/plan" replace viewTransition>
          {t('fullPlan.start.keep')}
        </Link>
      </Button>
    </>
  );
};

export default StartPlan;

const ACTION =
  'h-auto min-h-13 w-full rounded-[1.625rem] py-2 text-center text-base font-[650] whitespace-normal';

const salaryAmount = (typed: string): number => {
  if (amountSchema.safeParse({ amount: typed }).success) {
    return parseCurrencyInput(typed);
  } else {
    return 0;
  }
};

const asSchedules = (
  salary: ReturnType<typeof salaryDraft>,
  isIncomeMissing: boolean,
): RecurringExpense[] => {
  if (isIncomeMissing && 0 < salary.amount) {
    return [{ ...salary, id: 'typed', user_id: '', created_at: '' }];
  } else {
    return [];
  }
};

const IncomeLead = ({
  isMissing,
  typed,
  currency,
  month,
  format,
  onType,
}: {
  isMissing: boolean;
  typed: string;
  currency: string;
  month: PlanMonth;
  format: PlanFormat;
  onType: (value: string) => void;
}) => {
  const { t } = useTranslation();
  const fieldId = useId();

  if (isMissing) {
    return (
      <div className="space-y-2">
        <Label htmlFor={fieldId}>{t('fullPlan.start.ask')}</Label>
        <CurrencyInput
          id={fieldId}
          aria-describedby={`${fieldId}-note`}
          currency={currency}
          value={typed}
          onChange={onType}
          placeholder={t('common.amountZero')}
          autoComplete="off"
        />
        <p id={`${fieldId}-note`} className="text-xs text-muted-foreground">
          {t('fullPlan.start.askNote')}
        </p>
      </div>
    );
  } else {
    return (
      <>
        <p className="text-sm font-semibold text-muted-foreground">
          {t('fullPlan.start.income')}
        </p>
        <p className="mt-2 type-figure-xl text-[length:min(2.75rem,12vw)] whitespace-nowrap">
          {format(month.incomeReceived + month.incomeExpected)}
        </p>
      </>
    );
  }
};

const PreviewParts = ({
  preview,
  bills,
  savingsPct,
  format,
}: {
  preview: PlanPreview;
  bills: RecurringExpense[];
  savingsPct: number | null;
  format: PlanFormat;
}) => {
  const { t } = useTranslation();
  const notes: Record<PlanGroupId, string> = {
    bills: billsNote(bills, t),
    spending: t(`fullPlan.start.${preview.starter.spendingBasis}`),
    savings: t('fullPlan.start.savings', { pct: savingsPct ?? 0 }),
  };
  const parts = listParts(listGroups(preview.month)).filter(
    (part) => 0 < part.planned,
  );

  return (
    <ul className="mt-3">
      {parts.map((part) => (
        <PartRow
          key={part.id}
          fillClassName={PART_FILLS[part.id]}
          name={t(`fullPlan.groups.${part.id}.name`)}
          note={notes[part.id]}
          amount={format(part.planned)}
        />
      ))}
      <RestRow month={preview.month} format={format} />
    </ul>
  );
};

const billsNote = (bills: RecurringExpense[], t: TranslateFunction): string => {
  if (bills.some(isOccasional)) {
    return t('fullPlan.start.billsSpread', { count: bills.length });
  } else {
    return t('fullPlan.start.bills', { count: bills.length });
  }
};

// Without an income yet there is nothing to compare the plan with.
const RestRow = ({
  month,
  format,
}: {
  month: PlanMonth;
  format: PlanFormat;
}) => {
  const { t } = useTranslation();

  if (0 === month.incomes.length || 0 === month.unallocated) {
    return null;
  } else if (0 < month.unallocated) {
    return (
      <PartRow
        fillClassName="bg-primary"
        name={t('fullPlan.lead.free')}
        note={t('fullPlan.start.free')}
        amount={format(month.unallocated)}
      />
    );
  } else {
    return (
      <PartRow
        fillClassName="bg-transparent"
        name={t('fullPlan.lead.over')}
        note={t('fullPlan.start.over')}
        amount={format(-month.unallocated)}
      />
    );
  }
};

const PartRow = ({
  fillClassName,
  name,
  note,
  amount,
}: {
  fillClassName: string;
  name: string;
  note: string;
  amount: string;
}) => {
  return (
    <li className="flex items-center gap-3 py-3">
      <span
        aria-hidden="true"
        className={cn('size-2.5 shrink-0 rounded-[30%]', fillClassName)}
      />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
        <span className="min-w-0 flex-[1_1_7rem]">
          <span className="block text-[0.9375rem] font-semibold">{name}</span>
          <span className="block text-xs text-muted-foreground">{note}</span>
        </span>
        <span className="ml-auto max-w-full text-right font-[650] tabular-nums">
          {amount}
        </span>
      </span>
    </li>
  );
};
