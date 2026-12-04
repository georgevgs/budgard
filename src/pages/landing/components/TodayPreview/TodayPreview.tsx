import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import CalendarRange from 'lucide-react/dist/esm/icons/calendar-range';
import ChartSpline from 'lucide-react/dist/esm/icons/chart-spline';
import House from 'lucide-react/dist/esm/icons/house';
import List from 'lucide-react/dist/esm/icons/list';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import { BentoGrid, BentoTile } from '@/common/components/bento';
import { cn } from '@/constants/utils';

// The app's Today screen as it looks now, drawn from static copy: the answer
// on the orange slab, the three ways in, and what is coming up.
const TodayPreview = () => {
  const { t } = useTranslation();

  return (
    <div className="surface-card lift-soft p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 px-1 pt-1 pb-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-[0.8125rem] font-medium text-muted-foreground">
            {t('landing.hero.previewDate')}
          </p>
          <p className="type-title text-[1.5rem] leading-[1.15]">
            {t('today.greeting.morning')}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-bold text-background"
        >
          B
        </span>
      </div>

      <BentoGrid>
        <BentoTile tone="slab" isWide className="relative p-5">
          <Emoji3D
            emoji="💰"
            className="pointer-events-none absolute top-4 right-4 size-14 rotate-8 drop-shadow-[0_8px_14px_hsl(0_0%_0%/0.22)]"
          />
          <div className="flex flex-wrap items-center gap-2 pr-16">
            <span className="text-base leading-tight font-[650]">
              {t('today.tiles.safeToSpend')}
            </span>
            <span className="inline-flex min-h-6 items-center gap-1.5 rounded-[0.75rem] bg-foreground px-2.5 py-1 text-xs leading-tight font-[650] text-background">
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full bg-income"
              />
              {t('today.chip.comfortable')}
            </span>
          </div>
          <p className="mt-4 type-slab text-[2.75rem]">
            {t('landing.hero.previewSafeAmount')}
          </p>
          <p className="mt-2 text-base leading-snug font-[650]">
            {t('today.leftAfterBills')}
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <div
              aria-hidden="true"
              className="relative h-2 rounded-full bg-primary-foreground/34"
            >
              <div className="absolute inset-y-0 left-0 w-[44%] rounded-full bg-primary-foreground" />
              <div className="absolute -top-1 left-[47%] h-4 -translate-x-1/2 w-[3px] rounded-[2px] bg-foreground" />
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 text-sm leading-tight font-[650]">
              <span>
                {t('today.tile.spentOfBudget', {
                  spent: t('landing.hero.previewSpent'),
                  budget: t('landing.hero.previewBudget'),
                })}
              </span>
              <span>{t('today.tile.daysLeft', { count: 16 })}</span>
            </div>
          </div>
        </BentoTile>
      </BentoGrid>

      <div className="grid grid-cols-3 gap-2 pt-4 pb-5">
        <PreviewAction emoji="🧾" label={t('today.actions.expense')} />
        <PreviewAction emoji="💶" label={t('today.actions.income')} />
        <PreviewAction emoji="🗓️" label={t('navigation.recurring')} />
      </div>

      <p className="type-heading px-1">{t('today.upcoming.title')}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <PreviewBill
          emoji="💻"
          when={t('today.upcoming.tomorrow')}
          name={t('landing.hero.previewBill')}
          amount={t('landing.hero.previewBillAmount')}
        />
        <PreviewBill
          emoji="🎵"
          when={t('landing.hero.previewSubscriptionWhen')}
          name={t('landing.hero.previewSubscription')}
          amount={t('landing.hero.previewSubscriptionAmount')}
        />
      </div>

      <div className="glass-capsule mt-4 flex h-14 items-stretch p-1">
        {PREVIEW_TABS.map((tab) => (
          <PreviewTab
            key={tab.key}
            Icon={tab.Icon}
            label={t(`navigation.${tab.key}`)}
            isActive={'today' === tab.key}
          />
        ))}
      </div>
    </div>
  );
};

export default TodayPreview;

const PREVIEW_TABS: {
  key: string;
  Icon: ComponentType<{ className?: string }>;
}[] = [
  { key: 'today', Icon: House },
  { key: 'activity', Icon: List },
  { key: 'plan', Icon: CalendarRange },
  { key: 'trends', Icon: ChartSpline },
];

const PreviewAction = ({ emoji, label }: { emoji: string; label: string }) => {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5">
      <span
        aria-hidden="true"
        className="object-tile lift-soft flex size-12 items-center justify-center rounded-full"
      >
        <Emoji3D emoji={emoji} className="size-7" />
      </span>
      <span className="w-full truncate text-center text-xs font-medium text-secondary-foreground">
        {label}
      </span>
    </div>
  );
};

// Today's "Coming up" card: the object on a quiet well, then when, what and
// how much.
const PreviewBill = ({
  emoji,
  when,
  name,
  amount,
}: {
  emoji: string;
  when: string;
  name: string;
  amount: string;
}) => {
  return (
    <div className="tile flex flex-col gap-3 p-2 pb-3.5">
      <span className="object-tile flex h-20 items-center justify-center rounded-[1rem]">
        <Emoji3D
          emoji={emoji}
          className="size-12 drop-shadow-[0_8px_10px_hsl(0_0%_0%/0.14)]"
        />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 px-1.5">
        <span className="text-xs font-semibold text-muted-foreground">
          {when}
        </span>
        <span className="truncate text-sm leading-tight font-semibold">
          {name}
        </span>
        <span className="text-sm tabular-nums text-secondary-foreground">
          {amount}
        </span>
      </span>
    </div>
  );
};

// The real dock's states: a grey pill and an ink label for the current tab,
// muted grey for the rest.
const PreviewTab = ({
  Icon,
  label,
  isActive,
}: {
  Icon: ComponentType<{ className?: string }>;
  label: string;
  isActive: boolean;
}) => {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full',
        tabTone(isActive),
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="text-[10px] leading-none font-semibold">{label}</span>
    </div>
  );
};

const tabTone = (isActive: boolean): string => {
  if (isActive) {
    return 'bg-foreground/7 font-bold text-foreground';
  } else {
    return 'text-muted-foreground';
  }
};
