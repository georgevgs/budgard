import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { ScrollSafeDropdownMenuTrigger } from '@/common/components/common/ScrollSafeDropdownMenuTrigger';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/common/ui/dropdown-menu';
import MoreVertical from 'lucide-react/dist/esm/icons/more-vertical';
import { ConfirmDestructiveDialog } from '@/common/components/common/ConfirmDestructiveDialog';
import { useMenuOverlay } from '@/common/hooks/useMenuOverlay';
import type { RecurringExpense } from '@/types/RecurringExpense';

type RecurringExpenseCardActionsProps = {
  expense: RecurringExpense;
  onEdit: (expense: RecurringExpense) => void;
  onDelete: (id: string) => void;
};

export const RecurringExpenseCardActions = ({
  expense,
  onEdit,
  onDelete,
}: RecurringExpenseCardActionsProps) => {
  const { t } = useTranslation();
  const menu = useMenuOverlay<'delete'>();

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
        <DropdownMenuContent align="end" className="w-32">
          <DropdownMenuItem
            onClick={() => menu.handOffToAction(() => onEdit(expense))}
          >
            {t('common.edit')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => menu.handOffToOverlay('delete')}
            className="text-destructive-ink focus:text-destructive-ink"
          >
            {t('common.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDestructiveDialog
        open={'delete' === menu.overlay}
        title={t('recurring.deleteTitle')}
        description={t('recurring.deleteConfirmation')}
        confirmLabel={t('common.delete')}
        onOpenChange={menu.closeOverlay}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
};
