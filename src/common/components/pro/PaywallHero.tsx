import { useTranslation } from 'react-i18next';
import Crown from 'lucide-react/dist/esm/icons/crown';
import { DialogTitle, DialogDescription } from '@/common/ui/dialog';

// Top of the paywall sheet: a crown tile beside the Pro wordmark, and the
// one-line pitch. One row, so a short phone still shows the first feature.
export const PaywallHero = ({ reason }: { reason: string | null }) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-1.5 text-center">
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Crown className="size-5" />
        </div>
        <DialogTitle className="text-2xl font-bold tracking-tight">
          {t('pro.heroTitle')}
        </DialogTitle>
      </div>
      <DialogDescription className="mx-auto max-w-[17.5rem] text-sm leading-relaxed">
        {resolveDescription(reason, t('pro.dialogSubtitle'))}
      </DialogDescription>
    </div>
  );
};

// A blocked action says what was blocked, in place of the general pitch.
const resolveDescription = (reason: string | null, pitch: string): string => {
  if (null !== reason) {
    return reason;
  } else {
    return pitch;
  }
};
