import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UpgradeDialog } from '@/common/components/pro/UpgradeDialog';
import type { Subscription } from '@/types/Subscription';

const startCheckoutMock = vi.fn();
const startPortalMock = vi.fn();
const closeUpgradeMock = vi.fn();

// null = never subscribed (trial-eligible); any row means no trial CTA.
let mockSubscription: Subscription | null = null;
let mockPlansLoading = false;
const upgradeState: { reason: string | null } = { reason: null };

// jsdom cannot navigate; replace location so the redirect after checkout
// creation is observable instead of throwing.
Object.defineProperty(window, 'location', {
  value: { ...window.location, assign: vi.fn() },
  writable: true,
});

vi.mock('@/common/contexts/SubscriptionContext', () => ({
  useSubscription: () => ({
    subscription: mockSubscription,
    isPro: false,
    isLoading: false,
    refresh: vi.fn(),
    startCheckout: startCheckoutMock,
    startPortal: startPortalMock,
  }),
}));

vi.mock('@/common/contexts/UpgradeDialogContext', () => ({
  useUpgradeDialog: () => ({
    isUpgradeOpen: true,
    preferredPlan: 'yearly',
    reason: upgradeState.reason,
    openUpgrade: vi.fn(),
    closeUpgrade: closeUpgradeMock,
  }),
}));

vi.mock('@/common/hooks/useProPlans', () => ({
  useProPlans: () => ({
    prices: {
      monthly: { priceId: null, amount: 199, currency: 'EUR' },
      yearly: { priceId: null, amount: 1999, currency: 'EUR' },
    },
    isLoading: mockPlansLoading,
    monthlyLabel: mockPlansLoading ? '—' : '€1.99',
    yearlyLabel: mockPlansLoading ? '—' : '€19.99',
    yearlyPerMonthLabel: mockPlansLoading ? '—' : '€1.66',
  }),
}));

// The footnote's legal links need a router in scope.
const renderDialog = () =>
  render(
    <MemoryRouter>
      <UpgradeDialog />
    </MemoryRouter>,
  );

describe('UpgradeDialog', () => {
  beforeEach(() => {
    mockSubscription = null;
    mockPlansLoading = false;
    upgradeState.reason = null;
  });

  it('says what was blocked in place of the general pitch', () => {
    upgradeState.reason = 'pro.gate.receiptScan';
    renderDialog();

    expect(screen.getByText('pro.gate.receiptScan')).toBeInTheDocument();
    expect(screen.queryByText('pro.dialogSubtitle')).not.toBeInTheDocument();
  });

  it('gives the general pitch when opened without a reason', () => {
    renderDialog();

    expect(screen.getByText('pro.dialogSubtitle')).toBeInTheDocument();
  });

  it('shows both plan cards with the yearly plan selected by default', () => {
    renderDialog();

    expect(screen.getByText('pro.heroTitle')).toBeInTheDocument();
    expect(screen.getByText('€1.66')).toBeInTheDocument();
    expect(screen.getByText('€1.99')).toBeInTheDocument();

    const yearlyCard = screen.getByRole('radio', { checked: true });
    expect(yearlyCard).toHaveAccessibleName(/pro.yearly/);
    expect(yearlyCard).toHaveAttribute('name', 'upgrade-plan');
  });

  it('advertises the yearly saving and billing total on the yearly card', () => {
    renderDialog();

    // 199 vs floor(1999 / 12) = 166 → 17% off the monthly price.
    expect(screen.getByText('pro.savePercent')).toBeInTheDocument();
    expect(screen.getByText('pro.billedYearly')).toBeInTheDocument();
  });

  it('starts checkout with the default yearly plan', async () => {
    startCheckoutMock.mockResolvedValue('https://checkout.example/session');
    renderDialog();

    fireEvent.click(screen.getByText('pro.trialCta'));

    await waitFor(() => {
      expect(startCheckoutMock).toHaveBeenCalledWith('yearly');
    });
  });

  it('starts checkout with monthly after selecting the monthly card', async () => {
    startCheckoutMock.mockResolvedValue('https://checkout.example/session');
    renderDialog();

    fireEvent.click(screen.getByText('pro.monthly'));
    fireEvent.click(screen.getByText('pro.trialCta'));

    await waitFor(() => {
      expect(startCheckoutMock).toHaveBeenCalledWith('monthly');
    });
  });

  it('sends an unpaid or paused subscriber to the billing portal instead', async () => {
    startCheckoutMock.mockRejectedValue(new Error('manage_billing'));
    startPortalMock.mockResolvedValue(
      'https://billing.stripe.com/p/session/test',
    );
    renderDialog();

    fireEvent.click(screen.getByText('pro.trialCta'));

    await waitFor(() => {
      expect(window.location.assign).toHaveBeenCalledWith(
        'https://billing.stripe.com/p/session/test',
      );
    });
  });

  it('does not open the portal for any other checkout failure', async () => {
    startCheckoutMock.mockRejectedValue(new Error('Failed to start checkout'));
    startPortalMock.mockClear();
    renderDialog();

    fireEvent.click(screen.getByText('pro.trialCta'));

    await waitFor(() => {
      expect(startCheckoutMock).toHaveBeenCalled();
    });
    expect(startPortalMock).not.toHaveBeenCalled();
  });

  it('lists the full Pro feature set including early access', () => {
    renderDialog();

    expect(screen.getByText('pro.features.f3')).toBeInTheDocument();
    expect(screen.getByText('pro.features.f4')).toBeInTheDocument();
    expect(screen.getByText('pro.features.f5')).toBeInTheDocument();
    expect(screen.getByText('pro.features.f6')).toBeInTheDocument();
    expect(screen.getByText('pro.features.f9')).toBeInTheDocument();
    expect(screen.getByText('pro.features.f10')).toBeInTheDocument();
  });

  it('shows the trial CTA only for first-time subscribers', () => {
    renderDialog();

    expect(screen.getByText('pro.trialCta')).toBeInTheDocument();
  });

  it('says what a trial costs once it ends, for the selected plan', () => {
    renderDialog();

    expect(screen.getByText('pro.trialTerms.yearly')).toBeInTheDocument();

    fireEvent.click(screen.getByText('pro.monthly'));

    expect(screen.getByText('pro.trialTerms.monthly')).toBeInTheDocument();
  });

  it('shows the plain checkout CTA when a subscription row exists', () => {
    mockSubscription = { status: 'canceled' } as unknown as Subscription;
    renderDialog();

    expect(screen.getByText('pro.cta')).toBeInTheDocument();
    expect(screen.queryByText('pro.trialCta')).not.toBeInTheDocument();
    expect(screen.queryByText(/pro\.trialTerms/)).not.toBeInTheDocument();
  });

  it('keeps checkout disabled until a price source has settled', () => {
    mockPlansLoading = true;
    renderDialog();

    expect(
      screen.getByRole('button', { name: 'common.loading' }),
    ).toBeDisabled();
    expect(screen.queryByText('€1.99')).not.toBeInTheDocument();
  });

  it('links to the legal pages and closes the dialog on the way out', () => {
    renderDialog();

    const termsLink = screen.getByText('pro.legal.terms');
    expect(termsLink).toHaveAttribute('href', '/terms');

    fireEvent.click(termsLink);
    expect(closeUpgradeMock).toHaveBeenCalled();
  });
});
