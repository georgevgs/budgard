import { useTranslation } from 'react-i18next';
import { ProfileMenu } from '@/pages/today/components/ProfileMenu';

type TodayHeaderProps = {
  greeting: 'morning' | 'afternoon' | 'evening';
  dateLabel: string;
};

// Today's own header. There is no app bar behind it any more, so this is also
// where the account lives — the avatar is the way into Settings from the tab
// people land on.
export const TodayHeader = (props: TodayHeaderProps) => {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-12 items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-col-reverse gap-0.5">
        <h1 className="type-title text-[1.5rem] leading-[1.15]">
          {t(`today.greeting.${props.greeting}`)}
        </h1>
        <p className="text-[0.8125rem] leading-snug font-medium text-muted-foreground">
          {props.dateLabel}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ProfileMenu />
      </div>
    </div>
  );
};
