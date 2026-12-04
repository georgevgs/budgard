import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CategoryGlyph } from '@/common/components/common/CategoryGlyph';
import { ExpensesCardActions } from '@/pages/activity/components/ExpensesCardActions';
import { IncomeCardActions } from '@/pages/activity/components/IncomeCardActions';
import { cn } from '@/constants/utils';
import { describeAmount } from '@/constants/transactionAmount';
import type { Expense } from '@/types/Expense';
import type { TranslateFunction } from '@/constants/translate';

type ActivityTransactionRowProps = {
  transaction: Expense;
  currency: string;
  onExpenseEdit: (expense: Expense) => void;
  onExpenseDelete: (id: string) => void;
  onSaveAsTemplate: (expense: Expense) => void;
  onIncomeEdit: (income: Expense) => void;
  onIncomeDelete: (id: string) => void;
};

export const ActivityTransactionRow = (props: ActivityTransactionRowProps) => {
  const { t } = useTranslation();
  const { transaction } = props;
  const isIncome = transaction.type === 'income';
  const amount = describeAmount(
    transaction.amount,
    resolveKind(isIncome),
    props.currency,
  );
  const categoryName = renderCategoryName(transaction, t);

  return (
    <div className="flex min-h-15 items-center gap-1 pr-1.5">
      {/* The row opens the transaction rather than the editor. Correcting a
          typo is one more tap than it was, but "what was this and how often do
          I do it" is the question people actually bring to a list they scan
          every day — and the editor is the first action on the screen it
          lands on. */}
      <Link
        to={`/t/${transaction.id}`}
        viewTransition
        className="flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl py-2.5 pl-3 pr-2 text-left transition-[background-color,transform] hover:bg-foreground/4 active:scale-[0.985] active:bg-foreground/7 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {renderCategoryMark(transaction)}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="min-w-0 flex-[1_1_6rem]">
            <span className="block truncate text-[0.9375rem] font-semibold leading-tight">
              {transaction.description}
            </span>
            <span className="mt-1 block truncate text-[0.8125rem] leading-tight text-muted-foreground">
              {categoryName}
            </span>
          </span>
          <span
            className={cn(
              'ml-auto shrink-0 text-[0.9375rem] font-semibold tabular-nums',
              amount.tone,
            )}
            style={{ viewTransitionName: `tx-amount-${transaction.id}` }}
          >
            {amount.text}
          </span>
        </span>
      </Link>
      {renderActions(props, isIncome)}
    </div>
  );
};

// The category mark is shared with the rows Today draws, so the same
// transaction is headed by the same SVG wherever it is listed.
const renderCategoryMark = (transaction: Expense) => {
  return (
    <CategoryGlyph
      transaction={transaction}
      className="h-11 w-11 rounded-[0.875rem]"
      style={{ viewTransitionName: `tx-mark-${transaction.id}` }}
    />
  );
};

const renderCategoryName = (transaction: Expense, t: TranslateFunction) => {
  if (transaction.category?.name) {
    return transaction.category.name;
  }

  return t('activity.uncategorized');
};

const renderActions = (
  props: ActivityTransactionRowProps,
  isIncome: boolean,
) => {
  if (isIncome) {
    return (
      <IncomeCardActions
        income={props.transaction}
        onEdit={props.onIncomeEdit}
        onDelete={props.onIncomeDelete}
      />
    );
  }

  return (
    <ExpensesCardActions
      expense={props.transaction}
      onEdit={props.onExpenseEdit}
      onDelete={props.onExpenseDelete}
      onSaveAsTemplate={props.onSaveAsTemplate}
    />
  );
};

const resolveKind = (isIncome: boolean): 'expense' | 'income' => {
  if (isIncome) {
    return 'income';
  }

  return 'expense';
};
