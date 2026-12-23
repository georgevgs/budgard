import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/ui/alert-dialog';
import { ALERT_CANCEL, ALERT_DESTRUCTIVE } from '@/constants/sheetButton';

type TemplateDeleteDialogProps = {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export const TemplateDeleteDialog = ({
  open,
  onCancel,
  onConfirm,
}: TemplateDeleteDialogProps) => {
  const { t } = useTranslation();

  return (
    <AlertDialog open={open} onOpenChange={onCancel}>
      <AlertDialogContent className="sm:max-w-[425px]" onOpenChange={onCancel}>
        <AlertDialogHeader data-draggable-area>
          <AlertDialogTitle>{t('templates.deleteTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('templates.deleteConfirmation')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={ALERT_CANCEL}>
            {t('common.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className={ALERT_DESTRUCTIVE}>
            {t('common.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
