import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ subscriptionLoading: true }));

vi.mock('@/common/contexts/SubscriptionProvider', () => ({
  SubscriptionProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@/common/contexts/UpgradeDialogProvider', () => ({
  UpgradeDialogProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@/common/contexts/FinancialSpaceProvider', () => ({
  FinancialSpaceProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@/common/contexts/FinancialSpaceContext', () => ({
  useFinancialSpace: () => ({ activeOwnerId: 'owner-1' }),
}));

vi.mock('@/common/contexts/SubscriptionContext', () => ({
  useSubscription: () => ({ isLoading: state.subscriptionLoading }),
}));

vi.mock('@/common/contexts/DataProvider', () => ({
  DataProvider: ({ children }: { children: ReactNode }) => (
    <div data-testid="data-provider">{children}</div>
  ),
}));

vi.mock('@/common/components/common/AppLoadingSkeleton', () => ({
  AppLoadingSkeleton: () => <div>app-loading</div>,
}));

import { AuthenticatedProviders } from '@/common/contexts/AuthenticatedProviders';

const renderProviders = () =>
  render(
    <AuthenticatedProviders>
      <div>private-route</div>
    </AuthenticatedProviders>,
  );

describe('AuthenticatedProviders', () => {
  beforeEach(() => {
    state.subscriptionLoading = true;
  });

  it('loads data in parallel without rendering routes against an unknown plan', () => {
    const view = renderProviders();

    expect(screen.getByTestId('data-provider')).toBeInTheDocument();
    expect(screen.getByText('app-loading')).toBeInTheDocument();
    expect(screen.queryByText('private-route')).not.toBeInTheDocument();

    state.subscriptionLoading = false;
    view.rerender(
      <AuthenticatedProviders>
        <div>private-route</div>
      </AuthenticatedProviders>,
    );

    expect(screen.getByText('private-route')).toBeInTheDocument();
  });
});
