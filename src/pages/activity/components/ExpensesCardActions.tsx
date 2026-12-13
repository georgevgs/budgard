import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { ScrollSafeDropdownMenuTrigger } from '@/common/components/common/ScrollSafeDropdownMenuTrigger';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/common/ui/dropdown-menu';
import Bookmark from 'lucide-react/dist/esm/icons/bookmark';
import MoreVertical from 'lucide-react/dist/esm/icons/more-vertical';
import Pencil from 'lucide-react/dist/esm/icons/pencil';
import Receipt from 'lucide-react/dist/esm/icons/receipt';
import Split from 'lucide-react/dist/esm/icons/split';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import Undo2 from 'lucide-react/dist/esm/icons/undo-2';
import { useMenuOverlay } from '@/common/hooks/useMenuOverlay';
import { ExpenseDeleteDialog } from '@/pages/activity/components/ExpenseDeleteDialog';
import ReceiptViewer from '@/pages/activity/components/ReceiptViewer/ReceiptViewer';
import { SplitExpenseDialog } from '@/pages/activity/components/SplitExpenseDialog';
import { RefundExpenseDialog } from '@/pages/activity/components/RefundExpenseDialog';
import type { Expense } from '@/types/Expense';
import { canSplit } from '@/pages/activity/utils/splitEligibility';

type ExpenseOverlay = 'delete' | 'split' | 'refund' | 'receipt';

type ExpensesCardActionsProps = {
  expense: Expense;
  onEdit: (expense: Expense) => void;
  onDelete: (id: string) => void;
  onSaveAsTemplate: (expense: Expense) => void;
};

export const ExpensesCardActions = ({
  expense,
  onEdit,
  onDelete,
  onSaveAsTemplate,
}: ExpensesCardActionsProps) => {
  const { t } = useTranslation();
  const menu = useMenuOverlay<ExpenseOverlay>();
  const receiptPath = getReceiptPathOrNull(expense);

  const handleConfirmDelete = () => {
    onDelete(expense.id);
    menu.closeOverlay();
  };

  return (
    <>
      <DropdownMenu
        open={'menu' === menu.overlay}
        onOpenChange={menu.handleMenuOpenChange}
      >
        <ScrollSafeDropdownMenuTrigger
          asChild
          isOpen={'menu' === menu.overlay}
          onOpenChange={menu.handleMenuOpenChange}
        >
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 text-muted-foreground hover:text-foreground"
          >
            <MoreVertical className="h-4 w-4" />
            <span className="sr-only">{t('common.openMenu')}</span>
          </Button>
        </ScrollSafeDropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <EditMenuItem
            isVisible={false === isFilled(expense.recurring_expense_id)}
            onClick={() => menu.handOffToAction(() => onEdit(expense))}
          />
          <DropdownMenuItem
            onClick={() =>
              menu.handOffToAction(() => onSaveAsTemplate(expense))
            }
          >
            <Bookmark className="h-4 w-4" />
            {t('templates.saveAsTemplate')}
          </DropdownMenuItem>
          <SplitMenuItem
            isVisible={canSplit(expense)}
            onClick={() => menu.handOffToOverlay('split')}
          />
          <RefundMenuItem
            isVisible={canRefund(expense)}
            onClick={() => menu.handOffToOverlay('refund')}
          />
          <ReceiptMenuItem
            isVisible={null !== receiptPath}
            onClick={() => menu.showOverlay('receipt')}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => menu.handOffToOverlay('delete')}
            className="text-destructive-ink focus:text-destructive-ink"
          >
            <Trash2 className="h-4 w-4" />
            {t('common.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ExpenseDeleteDialog
        expense={expense}
        open={'delete' === menu.overlay}
        onOpenChange={menu.closeOverlay}
        onConfirm={handleConfirmDelete}
      />

      <ReceiptViewerSlot
        receiptPath={receiptPath}
        isOpen={'receipt' === menu.overlay}
        onClose={menu.closeOverlay}
      />
      <SplitDialogSlot
        isVisible={'split' === menu.overlay}
        expense={expense}
        onClose={menu.closeOverlay}
      />
      <RefundDialogSlot
        isVisible={'refund' === menu.overlay}
        expense={expense}
        onClose={menu.closeOverlay}
      />
    </>
  );
};

const isFilled = (value: string | null | undefined): boolean =>
  undefined !== value && null !== value && '' !== value;

const getReceiptPathOrNull = (expense: Expense): string | null => {
  const receiptPath = expense.receipt_path;

  if (undefined !== receiptPath && null !== receiptPath && '' !== receiptPath) {
    return receiptPath;
  } else {
    return null;
  }
};

const canRefund = (expense: Expense): boolean => 0 < expense.amount;

const EditMenuItem = ({
  isVisible,
  onClick,
}: {
  isVisible: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <DropdownMenuItem onClick={onClick}>
        <Pencil className="h-4 w-4" />
        {t('common.edit')}
      </DropdownMenuItem>
    );
  } else {
    return null;
  }
};

const SplitMenuItem = ({
  isVisible,
  onClick,
}: {
  isVisible: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <DropdownMenuItem onClick={onClick}>
        <Split className="h-4 w-4" />
        {t('expenses.split.action')}
      </DropdownMenuItem>
    );
  } else {
    return null;
  }
};

const RefundMenuItem = ({
  isVisible,
  onClick,
}: {
  isVisible: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <DropdownMenuItem onClick={onClick}>
        <Undo2 className="h-4 w-4" />
        {t('expenses.refund.action')}
      </DropdownMenuItem>
    );
  } else {
    return null;
  }
};

const ReceiptMenuItem = ({
  isVisible,
  onClick,
}: {
  isVisible: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <DropdownMenuItem onClick={onClick}>
        <Receipt className="h-4 w-4" />
        {t('receipt.receipt')}
      </DropdownMenuItem>
    );
  } else {
    return null;
  }
};

const SplitDialogSlot = ({
  isVisible,
  expense,
  onClose,
}: {
  isVisible: boolean;
  expense: Expense;
  onClose: () => void;
}) => {
  if (isVisible) {
    return <SplitExpenseDialog expense={expense} open onOpenChange={onClose} />;
  } else {
    return null;
  }
};

const RefundDialogSlot = ({
  isVisible,
  expense,
  onClose,
}: {
  isVisible: boolean;
  expense: Expense;
  onClose: () => void;
}) => {
  if (isVisible) {
    return (
      <RefundExpenseDialog expense={expense} open onOpenChange={onClose} />
    );
  } else {
    return null;
  }
};

const ReceiptViewerSlot = ({
  receiptPath,
  isOpen,
  onClose,
}: {
  receiptPath: string | null;
  isOpen: boolean;
  onClose: () => void;
}) => {
  if (null !== receiptPath) {
    return (
      <ReceiptViewer
        receiptPath={receiptPath}
        open={isOpen}
        onClose={onClose}
      />
    );
  } else {
    return null;
  }
};
