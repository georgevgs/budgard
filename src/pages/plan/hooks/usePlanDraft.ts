import { useTranslation } from 'react-i18next';
import {
  useCategoriesData,
  useDataConfig,
  useExpensesData,
  useIncomesData,
  useRecurringData,
} from '@/common/contexts/DataContext';
import { fromMinorUnits, toMinorUnits } from '@/constants/money';
import { parseCurrencyInput } from '@/constants/utils';
import { amountSchema } from '@/pages/plan/allocationValidations';
import { buildPlanPreview, salaryDraft } from '@/pages/plan/utils/planPreview';
import { suggestSavings, usualSpending } from '@/pages/plan/utils/starterPlan';
import { wholeInput } from '@/pages/plan/utils/wholeInput';
import type { RecurringExpense } from '@/types/RecurringExpense';

type PlanDraftInput = {
  now: Date;
  typedIncome: string;
  /** Null until the user changes it, so it follows the income and the bills. */
  typedSavings: string | null;
};

// The plan as the answers so far would make it, next to what the app knows.
export const usePlanDraft = ({
  now,
  typedIncome,
  typedSavings,
}: PlanDraftInput) => {
  const { t } = useTranslation();
  const { defaultCurrency: currency, defaultSavingsPct } = useDataConfig();
  const expenses = useExpensesData();
  const incomes = useIncomesData();
  const { categories } = useCategoriesData();
  const { recurringExpenses, recurringIncomes } = useRecurringData();

  const previewWith = (added: RecurringExpense[], savings: number) =>
    buildPlanPreview({
      rows: {
        expenses,
        incomes,
        recurringExpenses,
        recurringIncomes: [...recurringIncomes, ...added],
        categories,
      },
      savings,
      currency,
      now,
      t,
    });
  const isIncomeMissing =
    0 === previewWith([], 0).month.incomes.length &&
    false === recurringIncomes.some((income) => income.active);
  const salary = salaryDraft(amountOf(typedIncome), now, t);
  const added = asSchedules(salary, isIncomeMissing);
  const unsaved = previewWith(added, 0).month;
  const income = unsaved.incomeReceived + unsaved.incomeExpected;
  const suggested = fromMinorUnits(
    suggestSavings(income, unsaved.toSpend.total, defaultSavingsPct),
    currency,
  );
  const savings = typedSavings ?? wholeInput(suggested, currency);

  return {
    ...previewWith(added, toMinorUnits(amountOf(savings), currency)),
    bills: recurringExpenses.filter((bill) => bill.active),
    income,
    isIncomeMissing,
    isSavingsValid: '' === savings || isAmount(savings),
    leftAfterBills: unsaved.toSpend.total,
    salary,
    savings,
    usual: usualSpending({
      expenses,
      recurringExpenses,
      categories,
      currency,
      now,
    }),
  };
};

const isAmount = (typed: string): boolean =>
  amountSchema.safeParse({ amount: typed }).success;

const amountOf = (typed: string): number => {
  if (isAmount(typed)) {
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
