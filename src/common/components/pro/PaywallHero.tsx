import { useTranslation } from 'react-i18next';
import Crown from 'lucide-react/dist/esm/icons/crown';
import { DialogTitle, DialogDescription } from '@/common/ui/dialog';

// Top of the paywall sheet: a crown tile, the Pro wordmark, and the one-line
// pitch. There was an accent haze blurred behind the tile; it was the last
// coloured wash left inside the app, and on a white sheet it read as a stain
// rather than as light. The solid tile carries the brand on its own.
export const PaywallHero = ({ reason }: { reason: string | null }) => {
  const { t } = useTranslation();

  return (
    <div className="relative flex flex-col items-center gap-3 text-center">
      <div className="lift relative flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
        <Crown className="h-7 w-7" />
      </div>
      <div className="relative space-y-1.5">
        <DialogTitle className="text-2xl font-bold tracking-tight">
          {t('pro.heroTitle')}
        </DialogTitle>
        <DialogDescription className="mx-auto max-w-[280px] text-sm leading-relaxed">
          {resolveDescription(reason, t('pro.dialogSubtitle'))}
        </DialogDescription>
      </div>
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
