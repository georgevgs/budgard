import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { ScrollSafeDropdownMenuTrigger } from '@/common/components/common/ScrollSafeDropdownMenuTrigger';
import { ConfirmDestructiveDialog } from '@/common/components/common/ConfirmDestructiveDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/common/ui/dropdown-menu';
import MoreVertical from 'lucide-react/dist/esm/icons/more-vertical';
import Pencil from 'lucide-react/dist/esm/icons/pencil';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import { useMenuOverlay } from '@/common/hooks/useMenuOverlay';
import type { Expense } from '@/types/Expense';

type IncomeCardActionsProps = {
  income: Expense;
  onEdit: (income: Expense) => void;
  onDelete: (id: string) => void;
};

export const IncomeCardActions = ({
  income,
  onEdit,
  onDelete,
}: IncomeCardActionsProps) => {
  const { t } = useTranslation();
  const menu = useMenuOverlay<'delete'>();

  const handleConfirmDelete = () => {
    onDelete(income.id);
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
            isVisible={false === isFilled(income.recurring_expense_id)}
            onClick={() => menu.handOffToAction(() => onEdit(income))}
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

      <ConfirmDestructiveDialog
        open={'delete' === menu.overlay}
        title={t('income.deleteTitle')}
        description={t('income.deleteConfirmation') + t('common.actionUndone')}
        confirmLabel={t('common.delete')}
        onOpenChange={menu.closeOverlay}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
};

const isFilled = (value: string | null | undefined): boolean =>
  undefined !== value && null !== value && '' !== value;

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
