import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import CalendarRange from 'lucide-react/dist/esm/icons/calendar-range';
import ChartSpline from 'lucide-react/dist/esm/icons/chart-spline';
import Download from 'lucide-react/dist/esm/icons/download';
import House from 'lucide-react/dist/esm/icons/house';
import List from 'lucide-react/dist/esm/icons/list';
import { IosInstallModal } from '@/pages/landing/components/IosInstallModal';
import { Reveal } from '@/pages/landing/components/Reveal';
import { Button } from '@/common/ui/button';
import { useInstallPrompt } from '@/pages/landing/hooks/useInstallPrompt';
import { BentoGrid, BentoTile, TileLabel } from '@/common/components/bento';
import { cn } from '@/constants/utils';

type HeroProps = {
  onGetStarted: () => void;
};

type Tx = (key: string, opts?: Record<string, unknown>) => string;
type PreviewTab = {
  key: string;
  Icon: ComponentType<{ className?: string }>;
};

export const Hero = ({ onGetStarted }: HeroProps) => {
  const { t } = useTranslation();
  const install = useInstallPrompt();
  const [isIosModalOpen, setIsIosModalOpen] = useState(false);
  const shouldShowInstall =
    !install.isStandalone &&
    (install.isIosSafari || install.isAndroidInstallable);

  const handleInstall = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (install.isIosSafari) {
      setIsIosModalOpen(true);

      return;
    }
    void install.triggerAndroidInstall();
  };

  return (
    <section id="top" className="overflow-hidden bg-background">
      <div className="landing-gutter mx-auto grid max-w-6xl items-center gap-14 pb-20 pt-16 sm:pb-28 sm:pt-24 lg:grid-cols-[minmax(0,0.9fr)_minmax(27rem,1.1fr)] lg:gap-20">
        <div className="max-w-xl">
          <Reveal>{renderHeroCopy(t)}</Reveal>
          <Reveal delay={100}>
            {renderCtas(t, onGetStarted, shouldShowInstall, handleInstall)}
          </Reveal>
          <Reveal delay={180}>{renderTrustLine(t)}</Reveal>
        </div>
        <Reveal delay={180} className="mx-auto w-full max-w-[31rem]">
          {renderTodayPreview(t)}
        </Reveal>
      </div>
      <IosInstallModal open={isIosModalOpen} onOpenChange={setIsIosModalOpen} />
    </section>
  );
};

const renderHeroCopy = (t: Tx) => (
  <div>
    <TileLabel className="text-primary-ink">
      {t('landing.hero.eyebrow')}
    </TileLabel>
    <h1 className="mt-5 type-slab text-[2.9rem] leading-[0.96] text-foreground sm:text-[4rem] lg:text-[4.5rem]">
      {t('landing.hero.headingLine1')}
      <br />
      <span className="text-primary-ink">{t('landing.hero.headingLine2')}</span>
    </h1>
    <p className="mt-6 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
      {t('landing.hero.subtitle')}
    </p>
  </div>
);

const renderCtas = (
  t: Tx,
  onGetStarted: () => void,
  shouldShowInstall: boolean,
  handleInstall: () => void,
) => (
  <div className="mt-9 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
    <Button
      size="lg"
      onClick={onGetStarted}
      className="group h-12 rounded-full px-7 text-[15px] lift"
    >
      {t('landing.hero.primaryCta')}
      <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </Button>
    {renderInstallButton(t, shouldShowInstall, handleInstall)}
  </div>
);

const renderInstallButton = (
  t: Tx,
  shouldShowInstall: boolean,
  handleInstall: () => void,
) => {
  if (!shouldShowInstall) {
    return null;
  }

  return (
    <Button
      size="lg"
      variant="outline"
      onClick={handleInstall}
      className="h-12 rounded-full px-6"
    >
      <Download className="mr-1 h-4 w-4" />
      {t('landing.hero.installCta')}
    </Button>
  );
};

const renderTrustLine = (t: Tx) => (
  <p className="mt-6 max-w-lg text-xs leading-relaxed text-muted-foreground">
    {t('landing.hero.trust')}
  </p>
);

const renderTodayPreview = (t: Tx) => (
  <div className="surface-card p-3 lift-soft sm:p-4">
    <div className="flex items-end justify-between gap-4 px-2 pb-4 pt-2">
      <div>
        <p className="type-title">{t('navigation.today')}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t('landing.hero.previewDate')}
        </p>
      </div>
      <span className="rounded-full bg-muted px-3 py-2 text-xs font-semibold">
        {t('landing.hero.previewArrange')}
      </span>
    </div>
    <BentoGrid>
      {renderSafeToSpend(t)}
      {renderBudgetUsed(t)}
      {renderMonthPace(t)}
      {renderUpcoming(t)}
    </BentoGrid>
    {renderPreviewDock(t)}
  </div>
);

const renderSafeToSpend = (t: Tx) => (
  <BentoTile tone="slab" isWide className="p-5 sm:p-6">
    <div className="flex items-start justify-between gap-3">
      <span className="text-base leading-tight font-[650]">
        {t('today.tiles.safeToSpend')}
      </span>
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-foreground px-2.5 text-xs leading-none font-[650] text-background">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-income" />
        {t('today.chip.comfortable')}
      </span>
    </div>
    <p className="mt-5 type-slab text-[3rem]">
      {t('landing.hero.previewSafeAmount')}
    </p>
    <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 text-base leading-snug font-[650]">
      <p>{t('today.leftAfterBills')}</p>
      <p className="tabular-nums">{t('landing.hero.previewPerDay')}</p>
    </div>
  </BentoTile>
);

// Mirrors Today's "Left for today" tile: an ink ring, never the accent.
const renderBudgetUsed = (t: Tx) => (
  <BentoTile className="flex min-h-36 flex-col p-4.5">
    <div className="flex items-start justify-between gap-2">
      <TileLabel>{t('today.tiles.budgetUsed')}</TileLabel>
      <svg viewBox="0 0 36 36" aria-hidden="true" className="size-6 shrink-0">
        <circle
          cx="18"
          cy="18"
          r="14"
          fill="none"
          strokeWidth="5"
          className="stroke-muted"
        />
        <circle
          cx="18"
          cy="18"
          r="14"
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="65 88"
          transform="rotate(-90 18 18)"
          className="stroke-foreground"
        />
      </svg>
    </div>
    <p className="mt-3.5 type-figure">{t('landing.hero.previewLeftToday')}</p>
    <p className="mt-1.5 text-[0.8125rem] leading-snug text-muted-foreground">
      {t('today.tile.ofDaily', { amount: t('landing.hero.previewDaily') })}
    </p>
  </BentoTile>
);

// Mirrors Today's "Under allowance" tile: ink for a day under, grey for not.
const PREVIEW_DAYS = [true, true, false, true, true, false, true];

const renderMonthPace = (t: Tx) => (
  <BentoTile className="flex min-h-36 flex-col p-4.5">
    <TileLabel>{t('today.tiles.monthPace')}</TileLabel>
    <p className="mt-3.5 type-figure">
      {t('today.tile.underAllowanceDays', { count: 5, total: 7 })}
    </p>
    <div aria-hidden="true" className="mt-2.5 flex h-3.5 items-end gap-1">
      {PREVIEW_DAYS.map((isUnder, index) => (
        <span
          key={index}
          className={cn('flex-1 rounded-[4px]', previewBarClassName(isUnder))}
        />
      ))}
    </div>
  </BentoTile>
);

const previewBarClassName = (isUnder: boolean): string => {
  if (isUnder) {
    return 'h-full bg-foreground';
  } else {
    return 'h-[45%] bg-muted';
  }
};

const renderUpcoming = (t: Tx) => (
  <BentoTile isWide className="px-4.5 py-4">
    <div className="flex items-center justify-between gap-4">
      <TileLabel>{t('today.upcoming.title')}</TileLabel>
      <span className="text-xs font-medium text-muted-foreground">
        {t('landing.hero.previewUpcoming')}
      </span>
    </div>
    <div className="mt-3 flex items-center gap-3 text-sm">
      <span className="text-[0.6875rem] font-semibold uppercase text-muted-foreground">
        {t('landing.hero.previewBillDay')}
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">
        {t('landing.hero.previewBill')}
      </span>
      <span className="shrink-0 font-semibold tabular-nums">€48.40</span>
    </div>
  </BentoTile>
);

const renderPreviewDock = (t: Tx) => {
  const tabs: PreviewTab[] = [
    { key: 'today', Icon: House },
    { key: 'activity', Icon: List },
    { key: 'plan', Icon: CalendarRange },
    { key: 'trends', Icon: ChartSpline },
  ];

  return (
    <div className="glass-capsule mt-3 flex h-14 items-stretch p-1">
      {tabs.map((tab) => renderPreviewTab(tab, t))}
    </div>
  );
};

// The real dock's states: a grey pill and an ink label for the current tab,
// muted grey for the rest. No accent wash.
const previewTabTone = (isActive: boolean): string => {
  if (isActive) {
    return 'bg-foreground/7 font-bold text-foreground';
  } else {
    return 'text-muted-foreground';
  }
};

const renderPreviewTab = (tab: PreviewTab, t: Tx) => {
  return (
    <div
      key={tab.key}
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full',
        previewTabTone('today' === tab.key),
      )}
    >
      <tab.Icon className="h-4 w-4" />
      <span className="text-[10px] font-semibold leading-none">
        {t(`navigation.${tab.key}`)}
      </span>
    </div>
  );
};
