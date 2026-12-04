import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { SectionShell } from '@/pages/landing/components/SectionShell';
import { EyebrowLabel } from '@/pages/landing/components/EyebrowLabel';
import { Reveal } from '@/pages/landing/components/Reveal';
import Check from 'lucide-react/dist/esm/icons/check';
import {
  useProPlans,
  type UseProPlansReturn,
} from '@/common/hooks/useProPlans';
import { yearlySavingsPercent, type ProPlanId } from '@/constants/proPlans';

type PricingProps = {
  onGetStarted: () => void;
  onGetPro: (plan: Cycle) => void;
};

type Tx = (key: string, opts?: Record<string, unknown>) => string;
type Cycle = ProPlanId;

export const Pricing = ({ onGetStarted, onGetPro }: PricingProps) => {
  const { t } = useTranslation();
  const plans = useProPlans();
  const [cycle, setCycle] = useState<Cycle>('yearly');

  return (
    <SectionShell id="pricing" tone="muted">
      <Reveal>{renderHeader(t)}</Reveal>
      <Reveal delay={100}>{renderToggle(t, cycle, setCycle, plans)}</Reveal>
      <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl mx-auto">
        <Reveal delay={150}>{renderFreeCard(t, onGetStarted)}</Reveal>
        <Reveal delay={250}>{renderProCard(t, cycle, plans, onGetPro)}</Reveal>
      </div>
    </SectionShell>
  );
};
const renderHeader = (t: Tx) => (
  <div className="text-center max-w-2xl mx-auto">
    <EyebrowLabel>{t('landing.pricing.eyebrow')}</EyebrowLabel>
    <h2 className="type-heading mt-3 text-3xl leading-[1.08] sm:text-4xl md:text-5xl">
      {t('landing.pricing.heading')}
    </h2>
    <p className="mt-4 text-base text-muted-foreground">
      {t('landing.pricing.body')}
    </p>
  </div>
);

const renderToggle = (
  t: Tx,
  cycle: Cycle,
  setCycle: (c: Cycle) => void,
  plans: UseProPlansReturn,
) => (
  <div className="mt-8 flex justify-center">
    <div className="segmented">
      {renderToggleButton(t, 'monthly', cycle, setCycle, plans)}
      {renderToggleButton(t, 'yearly', cycle, setCycle, plans)}
    </div>
  </div>
);

const renderToggleButton = (
  t: Tx,
  value: Cycle,
  current: Cycle,
  setCycle: (c: Cycle) => void,
  plans: UseProPlansReturn,
) => {
  const isActive = current === value;
  const labelKey = getLabelKey(value);

  return (
    <button
      type="button"
      onClick={() => setCycle(value)}
      data-active={isActive}
      className="segmented-item text-sm"
    >
      {t(labelKey)}
      {renderSaveBadge(t, value, plans)}
    </button>
  );
};

const getLabelKey = (value: Cycle): string => {
  if (value === 'monthly') {
    return 'landing.pricing.monthly';
  }

  return 'landing.pricing.yearly';
};

// Computed from the live prices so the badge can never drift from what
// checkout actually charges — same basis as the paywall's savings badge.
const renderSaveBadge = (t: Tx, value: Cycle, plans: UseProPlansReturn) => {
  if (value !== 'yearly' || plans.isLoading) {
    return null;
  }

  const percent = yearlySavingsPercent(plans.prices);
  if (percent <= 0) {
    return null;
  }

  return (
    <span className="ml-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
      {t('landing.pricing.savePercent', { percent })}
    </span>
  );
};

const renderFreeCard = (t: Tx, onGetStarted: () => void) => (
  <div className="surface-card flex flex-col p-8">
    <h3 className="type-heading text-lg">{t('landing.pricing.free.title')}</h3>
    <p className="mt-1 text-sm text-muted-foreground">
      {t('landing.pricing.free.subtitle')}
    </p>
    <div className="mt-6 flex flex-wrap items-baseline gap-x-1.5">
      <span className="type-figure-xl text-5xl">€0</span>
      <span className="text-sm text-muted-foreground">
        {t('landing.pricing.forever')}
      </span>
    </div>
    <Button
      onClick={onGetStarted}
      variant="outline"
      className="mt-6 h-auto min-h-11 rounded-[1.375rem] py-2 leading-snug whitespace-normal"
    >
      {t('landing.pricing.free.cta')}
    </Button>
    <ul className="mt-8 space-y-3">
      {[1, 2, 3, 4, 5, 6, 7].map((n) =>
        renderFeature(t(`landing.pricing.free.feature${n}`)),
      )}
    </ul>
  </div>
);

const renderProCard = (
  t: Tx,
  cycle: Cycle,
  plans: UseProPlansReturn,
  onGetPro: (plan: Cycle) => void,
) => (
  <div className="surface-card relative flex flex-col p-8 ring-2 ring-foreground lift-soft">
    <div className="absolute -top-3 left-8 px-2.5 h-6 inline-flex items-center rounded-full bg-foreground text-background text-[11px] font-semibold tracking-wide">
      {t('landing.pricing.recommended')}
    </div>
    <h3 className="type-heading text-lg">{t('landing.pricing.pro.title')}</h3>
    <p className="mt-1 text-sm text-muted-foreground">
      {t('landing.pricing.pro.subtitle')}
    </p>
    {renderProPrice(t, cycle, plans)}
    <Button
      onClick={() => onGetPro(cycle)}
      disabled={plans.isLoading}
      className="mt-6 h-auto min-h-11 rounded-[1.375rem] py-2 leading-snug whitespace-normal"
    >
      {t('landing.pricing.pro.cta')}
    </Button>
    <p className="mt-2 text-center text-xs text-muted-foreground">
      {t('landing.pricing.pro.trialNote')}
    </p>
    <ul className="mt-8 space-y-3">
      {[1, 2, 3, 4, 5, 6, 7].map((featureNumber) =>
        renderFeature(t(`landing.pricing.pro.feature${featureNumber}`)),
      )}
    </ul>
  </div>
);

const renderProPrice = (t: Tx, cycle: Cycle, plans: UseProPlansReturn) => {
  if (cycle === 'monthly') {
    return (
      <div className="mt-6 flex flex-wrap items-baseline gap-x-1.5">
        <span className="type-figure-xl text-5xl">{plans.monthlyLabel}</span>
        <span className="text-sm text-muted-foreground">
          {t('landing.pricing.perMonth')}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="type-figure-xl text-5xl">
          {plans.yearlyPerMonthLabel}
        </span>
        <span className="text-sm text-muted-foreground">
          {t('landing.pricing.perMonth')}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
        {t('landing.pricing.billedYearly', { price: plans.yearlyLabel })}
      </p>
    </div>
  );
};

const renderFeature = (label: string) => (
  <li key={label} className="flex items-start gap-3 text-sm">
    <Check className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
    <span className="min-w-0 text-foreground/85">{label}</span>
  </li>
);
