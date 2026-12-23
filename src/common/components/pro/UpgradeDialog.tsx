import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import { Button } from '@/common/ui/button';
import { Dialog, DialogContent } from '@/common/ui/dialog';
import { PaywallHero } from '@/common/components/pro/PaywallHero';
import { PaywallFeatures } from '@/common/components/pro/PaywallFeatures';
import { PaywallPlans } from '@/common/components/pro/PaywallPlans';
import { useSubscription } from '@/common/contexts/SubscriptionContext';
import { useUpgradeDialog } from '@/common/contexts/UpgradeDialogContext';
import { useToast } from '@/common/hooks/useToast';
import {
  useProPlans,
  type UseProPlansReturn,
} from '@/common/hooks/useProPlans';
import { useCurrentDate } from '@/common/hooks/useCurrentDate';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { CheckoutPlan } from '@/common/api/subscriptionService';
import type { TranslateFunction } from '@/constants/translate';

export const UpgradeDialog = () => {
  const { t } = useTranslation();
  const { isUpgradeOpen, closeUpgrade, preferredPlan, reason } =
    useUpgradeDialog();
  const { subscription, startCheckout, startPortal } = useSubscription();

  // No subscription row means the user never subscribed — the server gives
  // first-timers a free trial, so the CTA should say so. The server is the
  // authority; this only picks the label.
  const isTrialEligible = subscription === null;
  const { toast } = useToast();
  const plans = useProPlans();
  const [plan, setPlan] = useState<CheckoutPlan>(preferredPlan);
  const [isRedirecting, setIsRedirecting] = useState(false);

  // Each open starts on the caller's preferred plan (e.g. the plan chosen on
  // the landing page) instead of whatever the last visit left selected.
  const [prevInputs, setPrevInputs] = useState({
    isUpgradeOpen,
    preferredPlan,
  });
  const inputsChanged =
    prevInputs.isUpgradeOpen !== isUpgradeOpen ||
    prevInputs.preferredPlan !== preferredPlan;
  if (inputsChanged) {
    setPrevInputs({ isUpgradeOpen, preferredPlan });
    if (isUpgradeOpen) {
      setPlan(preferredPlan);
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      closeUpgrade();
    }
  };

  const handleCheckout = async () => {
    setIsRedirecting(true);
    try {
      const url = await resolveCheckoutUrl(plan, startCheckout, startPortal);
      window.location.assign(url);
    } catch {
      toast({ variant: 'destructive', title: t('pro.checkoutError') });
      setIsRedirecting(false);
    }
  };

  const ctaLabel = resolveCtaLabel(
    isRedirecting,
    plans.isLoading,
    isTrialEligible,
    t,
  );

  return (
    <Dialog open={isUpgradeOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="@container gap-0 p-0 sm:max-w-[400px]"
        onOpenChange={handleOpenChange}
      >
        <div
          className="flex shrink-0 justify-center pt-3 pb-2 sm:hidden"
          data-drag-handle
        >
          <div className="h-1.5 w-12 rounded-full bg-muted-foreground/20" />
        </div>
        {/* Under 18rem of width the text is an accessibility size. The whole
            sheet scrolls then and only the button stays pinned, or the terms
            would cover the prices. */}
        <div className="flex min-h-0 flex-1 flex-col @max-[18rem]:block @max-[18rem]:overflow-y-auto @max-[18rem]:overscroll-contain">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 @max-[18rem]:px-[20px] pt-2 pb-4 sm:pt-10 @max-[18rem]:overflow-visible">
            <PaywallHero reason={reason} />
            <div className="mt-4">
              <PaywallPlans plan={plan} onSelect={setPlan} plans={plans} />
            </div>
            <div className="mt-4">
              <PaywallFeatures />
            </div>
          </div>
          <div className="sticky bottom-0 shrink-0 border-t border-border/40 bg-card px-6 @max-[18rem]:px-[20px] pt-4 pb-3 @max-[18rem]:pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <Button
              onClick={handleCheckout}
              disabled={isRedirecting || plans.isLoading}
              className="lift h-auto min-h-[52px] w-full rounded-[26px] px-[16px] text-[17px] leading-snug font-semibold whitespace-normal"
            >
              {ctaLabel}
            </Button>
          </div>
          <div className="shrink-0 space-y-3 px-6 @max-[18rem]:px-[20px] pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-6">
            <TrialTerms isVisible={isTrialEligible} plan={plan} plans={plans} />
            <Footnote onNavigate={closeUpgrade} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// An unpaid or paused subscription is still live in Stripe, and checkout
// refuses to open a second one beside it (`manage_billing`). The portal is
// where it gets paid or resumed, so that is where the button leads instead.
const resolveCheckoutUrl = async (
  plan: CheckoutPlan,
  startCheckout: (plan: CheckoutPlan) => Promise<string>,
  startPortal: () => Promise<string>,
): Promise<string> => {
  try {
    return await startCheckout(plan);
  } catch (error) {
    if (error instanceof Error && error.message === 'manage_billing') {
      return startPortal();
    }

    throw error;
  }
};

const resolveCtaLabel = (
  isRedirecting: boolean,
  isPlansLoading: boolean,
  isTrialEligible: boolean,
  t: TranslateFunction,
): string => {
  if (isRedirecting) {
    return t('pro.redirecting');
  }
  if (isPlansLoading) {
    return t('common.loading');
  }
  if (isTrialEligible) {
    return t('pro.trialCta');
  }

  return t('pro.cta');
};

// The same length as trial_period_days in the stripe-checkout function.
const TRIAL_DAYS = 7;

const TrialTerms = ({
  isVisible,
  plan,
  plans,
}: {
  isVisible: boolean;
  plan: CheckoutPlan;
  plans: UseProPlansReturn;
}) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const now = useCurrentDate();

  if (isVisible) {
    const trialEnd = format(addDays(now, TRIAL_DAYS), 'd MMMM', {
      locale: dateLocale,
    });

    return (
      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        {t(`pro.trialTerms.${plan}`, {
          date: trialEnd,
          price: resolvePlanPrice(plan, plans),
        })}
      </p>
    );
  } else {
    return null;
  }
};

const resolvePlanPrice = (
  plan: CheckoutPlan,
  plans: UseProPlansReturn,
): string => {
  if ('yearly' === plan) {
    return plans.yearlyLabel;
  } else {
    return plans.monthlyLabel;
  }
};

// "Cancel anytime · Terms · Privacy" — the reassurance line every good
// paywall closes on. Links close the dialog so the page behind is visible.
const Footnote = ({ onNavigate }: { onNavigate: () => void }) => {
  const { t } = useTranslation();

  return (
    <p className="text-center text-[11px] text-muted-foreground">
      {t('pro.cancelAnytime')}
      <span aria-hidden className="mx-1.5">
        ·
      </span>
      <Link
        to="/terms"
        onClick={onNavigate}
        className="underline underline-offset-2 hover:text-foreground"
      >
        {t('pro.legal.terms')}
      </Link>
      <span aria-hidden className="mx-1.5">
        ·
      </span>
      <Link
        to="/privacy"
        onClick={onNavigate}
        className="underline underline-offset-2 hover:text-foreground"
      >
        {t('pro.legal.privacy')}
      </Link>
    </p>
  );
};
