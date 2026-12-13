import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsView from '@/pages/settings/SettingsView';

type MockSession = { user: { email: string } } | null;

const state: { session: MockSession } = {
  session: { user: { email: 'me@example.com' } },
};

vi.mock('@/common/contexts/AuthContext', () => ({
  useAuth: () => ({ session: state.session }),
}));

vi.mock('@/common/contexts/DataContext', () => ({
  useDataConfig: () => ({ dailyReminderHour: 8, notificationPreferences: {} }),
}));

vi.mock('@/pages/settings/hooks/usePushNotifications', () => ({
  usePushNotifications: () => ({
    state: 'idle',
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
  }),
}));

vi.mock('@/pages/settings/hooks/useSettingsHandlers', () => ({
  useSettingsHandlers: () => ({
    theme: 'light',
    accent: 'orange',
    isHapticsSupported: true,
    areHapticsEnabled: true,
    isDeleting: false,
    handleHapticsToggle: vi.fn(),
    handleThemeSelect: vi.fn(),
    handleAccentSelect: vi.fn(),
    handleDailyReminderToggle: vi.fn(),
    handleDailyReminderTimeChange: vi.fn(),
    handlePreferenceToggle: vi.fn(),
    handleSignOut: vi.fn(),
    handleConfirmDelete: vi.fn(),
  }),
}));

vi.mock('@/common/components/onDemandData/OnDemandData', () => ({
  OnDemandData: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/common/components/common/ObjectTile/ObjectTile', () => ({
  default: () => null,
}));

vi.mock('@/common/components/common/PageHeader', () => ({
  PageHeader: ({ title, subtitle }: { title: string; subtitle: string }) => (
    <div>
      <h1>{title}</h1>
      <p data-testid="subtitle">{subtitle}</p>
    </div>
  ),
}));

vi.mock('@/pages/settings/components/ProfileSection', () => ({
  ProfileSection: ({ email }: { email: string | undefined }) => (
    <div data-testid="profile">{email}</div>
  ),
}));
vi.mock('@/pages/settings/components/BillingSection', () => ({
  BillingSection: () => <div data-testid="billing" />,
}));
vi.mock('@/pages/settings/components/AppearanceSection', () => ({
  AppearanceSection: () => <div data-testid="appearance" />,
}));
vi.mock('@/pages/settings/components/LanguageSection', () => ({
  LanguageSection: () => <div data-testid="language" />,
}));
vi.mock('@/pages/settings/components/CurrencySection', () => ({
  CurrencySection: () => <div data-testid="currency" />,
}));
vi.mock('@/pages/settings/components/NotificationsSection', () => ({
  NotificationsSection: () => <div data-testid="notifications" />,
}));
vi.mock('@/pages/settings/components/SecuritySection', () => ({
  SecuritySection: () => <div data-testid="security" />,
}));
vi.mock('@/pages/settings/components/DataManagementSection', () => ({
  DataManagementSection: () => <div data-testid="data-management" />,
}));
vi.mock('@/pages/settings/components/ImportsSection', () => ({
  ImportsSection: () => <div data-testid="imports" />,
}));
vi.mock('@/pages/settings/components/AboutSection', () => ({
  AboutSection: () => <div data-testid="about" />,
}));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/settings/:section?" element={<SettingsView />} />
      </Routes>
    </MemoryRouter>,
  );

describe('SettingsView', () => {
  beforeEach(() => {
    state.session = { user: { email: 'me@example.com' } };
  });

  it('lists the five group links and About on the index', () => {
    renderAt('/settings');

    const nav = screen.getByRole('navigation', { name: 'settings.title' });
    const hrefs = Array.from(nav.querySelectorAll('a')).map((link) =>
      link.getAttribute('href'),
    );

    expect(hrefs).toEqual([
      '/settings/account',
      '/settings/imports',
      '/settings/preferences',
      '/settings/notifications',
      '/settings/data',
    ]);
    expect(
      screen.getByText('settings.groups.account.title'),
    ).toBeInTheDocument();
    expect(screen.getByText('settings.groups.data.title')).toBeInTheDocument();
    expect(screen.getByTestId('about')).toBeInTheDocument();
  });

  it('shows the profile with the session email and billing on account', () => {
    renderAt('/settings/account');

    expect(screen.getByTestId('profile')).toHaveTextContent('me@example.com');
    expect(screen.getByTestId('billing')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('passes no email to the profile without a session', () => {
    state.session = null;
    renderAt('/settings/account');

    expect(screen.getByTestId('profile')).toHaveTextContent('');
  });

  it('shows appearance, language and currency on preferences', () => {
    renderAt('/settings/preferences');

    expect(screen.getByTestId('appearance')).toBeInTheDocument();
    expect(screen.getByTestId('language')).toBeInTheDocument();
    expect(screen.getByTestId('currency')).toBeInTheDocument();
  });

  it('shows notifications and security on notifications', () => {
    renderAt('/settings/notifications');

    expect(screen.getByTestId('notifications')).toBeInTheDocument();
    expect(screen.getByTestId('security')).toBeInTheDocument();
  });

  it('shows data management on data', () => {
    renderAt('/settings/data');

    expect(screen.getByTestId('data-management')).toBeInTheDocument();
  });

  it('shows imports on imports and on the legacy connections path', () => {
    renderAt('/settings/imports');
    expect(screen.getByTestId('imports')).toBeInTheDocument();
  });

  it('shows imports on the legacy connections path', () => {
    renderAt('/settings/connections');

    expect(screen.getByTestId('imports')).toBeInTheDocument();
  });

  it('redirects an unknown section to the index', () => {
    renderAt('/settings/nope');

    expect(
      screen.getByRole('navigation', { name: 'settings.title' }),
    ).toBeInTheDocument();
  });

  it('titles the index and a section', () => {
    const index = renderAt('/settings');
    expect(
      screen.getByRole('heading', { name: 'settings.title' }),
    ).toBeInTheDocument();
    index.unmount();

    renderAt('/settings/data');
    expect(
      screen.getByRole('heading', { name: 'settings.groups.data.title' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('subtitle')).toHaveTextContent(
      'settings.groups.data.description',
    );
  });
});
