import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/common/ui/dialog';
import { OtpForm } from '@/pages/landing/components/OtpForm';
import { useTranslation } from 'react-i18next';

type LoginModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export const LoginModal = ({ open, onOpenChange }: LoginModalProps) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[425px] p-0 gap-0"
        onOpenChange={onOpenChange}
      >
        {/* Mobile drag handle */}
        <div
          className="flex justify-center pt-3 pb-2 sm:hidden"
          data-drag-handle
        >
          <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full" />
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6 sm:pt-6">
          <DialogHeader className="px-10 sm:pl-0" data-draggable-area>
            <DialogTitle>{t('auth.emailTitle')}</DialogTitle>
            <DialogDescription>{t('auth.emailVerification')}</DialogDescription>
          </DialogHeader>
          <OtpForm onSuccess={() => onOpenChange(false)} />
        </div>
      </DialogContent>
    </Dialog>
  );
};
