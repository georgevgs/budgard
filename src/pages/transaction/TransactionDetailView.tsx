import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useQuickAdd } from '@/common/contexts/QuickAddContext';
import { useDelayedLoading } from '@/common/hooks/useDelayedLoading';
import { useTransactionDetail } from '@/pages/transaction/hooks/useTransactionDetail';
import { TransactionsLoading } from '@/common/components/common/TransactionsLoading';
import { BackButton } from '@/common/components/common/BackButton';
import { TransactionHero } from '@/pages/transaction/components/TransactionHero';
import { TransactionMeta } from '@/pages/transaction/components/TransactionMeta';
import { TransactionNote } from '@/pages/transaction/components/TransactionNote';
import { TransactionInsight } from '@/pages/transaction/components/TransactionInsight';
import { TransactionActions } from '@/pages/transaction/components/TransactionActions';
import type { Expense } from '@/types/Expense';
import type { TranslateFunction } from '@/constants/translate';

const TransactionDetailView = () => {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { isInitialized } = useDataConfig();
  const { handleExpenseEdit, handleIncomeEdit } = useQuickAdd();
  const detail = useTransactionDetail(id);
  const showSkeleton = useDelayedLoading(!isInitialized);

  if (!isInitialized) {
    return renderLoading(showSkeleton);
  }

  const { transaction } = detail;
  if (!transaction) {
    return renderNotFound(t);
  }

  return (
    <div className="page-shell pb-10">
      {/* The screen's only chrome. Detail is a centred hero rather than a
          titled page, so it takes the back button on its own instead of
          through PageHeader — but it is the same control in the same place. */}
      <div className="flex">
        <BackButton />
      </div>
      <div className="mt-2 space-y-7">
        <TransactionHero
          transaction={transaction}
          currency={detail.currency}
          isIncome={detail.isIncome}
        />
        <TransactionMeta
          transaction={transaction}
          isExcluded={detail.isExcluded}
        />
        <TransactionNote
          value={detail.note}
          isDirty={detail.isNoteDirty}
          onChange={detail.setNote}
          onSave={() => void detail.saveNote()}
        />
        <TransactionInsight
          description={transaction.description}
          monthTotal={detail.monthTotal}
          monthCount={detail.monthCount}
          yearTotal={detail.yearTotal}
          yearCount={detail.yearCount}
          similar={detail.similar}
          currency={detail.currency}
        />
        <TransactionActions
          isExcluded={detail.isExcluded}
          onToggleExcluded={() => void detail.toggleExcluded()}
          onEdit={() =>
            openEditor(detail.isIncome, transaction, {
              handleExpenseEdit,
              handleIncomeEdit,
            })
          }
          onDelete={() => void detail.remove()}
        />
      </div>
    </div>
  );
};

export default TransactionDetailView;

type Editors = {
  handleExpenseEdit: (transaction: Expense) => void;
  handleIncomeEdit: (transaction: Expense) => void;
};

// Editing still happens in the existing form dialog. The detail screen is
// where you look at a transaction; changing its amount or date is a different
// job and already has a surface that does it well.
const openEditor = (
  isIncome: boolean,
  transaction: Expense,
  editors: Editors,
) => {
  if (isIncome) {
    editors.handleIncomeEdit(transaction);

    return;
  }

  editors.handleExpenseEdit(transaction);
};

const renderLoading = (showSkeleton: boolean) => {
  if (!showSkeleton) {
    return null;
  }

  return <TransactionsLoading />;
};

// Reachable by deep link and by pressing back onto a row that has since been
// deleted, so it needs a real answer rather than an empty screen.
const renderNotFound = (t: TranslateFunction) => (
  <div className="page-shell">
    <div
      className="mt-10 rounded-2xl border border-dashed border-border/50 px-5 py-12 text-center"
      role="status"
    >
      <p className="type-heading">{t('transaction.notFound')}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        {t('transaction.notFoundBody')}
      </p>
      <Link
        to="/activity"
        viewTransition
        className="mt-5 inline-flex min-h-11 items-center rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t('transaction.backToActivity')}
      </Link>
    </div>
  </div>
);
