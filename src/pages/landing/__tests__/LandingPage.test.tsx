import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/config/i18n', () => ({
  changeAppLanguage: vi.fn(),
}));

vi.mock('@/pages/landing/hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => ({
    isStandalone: false,
    isIosSafari: false,
    isAndroidInstallable: false,
    triggerAndroidInstall: vi.fn(),
  }),
}));

vi.mock('@/pages/landing/components/OtpForm', () => ({
  OtpForm: () => <div data-testid="otp-form" />,
}));

import LandingPage from '@/pages/landing/LandingPage';

class IntersectionObserverStub {
  observe = vi.fn();
  disconnect = vi.fn();
}

vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);

const renderLanding = () =>
  render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  );

describe('LandingPage', () => {
  it('does not show the sign-in dialog before any tap', () => {
    renderLanding();

    expect(screen.queryByText('auth.emailTitle')).not.toBeInTheDocument();
  });

  it('loads and opens the sign-in dialog from the hero button', async () => {
    renderLanding();

    fireEvent.click(screen.getByText('landing.hero.primaryCta'));

    expect(await screen.findByText('auth.emailTitle')).toBeInTheDocument();
  });
});
