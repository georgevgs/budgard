import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const mockSignOutEverywhere = vi.hoisted(() => vi.fn());
vi.mock('@/common/api/authApi', () => ({
  authApi: { signOutEverywhere: mockSignOutEverywhere },
}));

const mockToast = vi.hoisted(() => vi.fn());
vi.mock('@/common/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

import { useSecuritySettings } from '@/pages/settings/hooks/useSecuritySettings';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useSecuritySettings sign out everywhere', () => {
  it('shows a destructive toast when the request fails', async () => {
    mockSignOutEverywhere.mockResolvedValue({ error: { message: 'offline' } });
    const { result } = renderHook(() => useSecuritySettings());

    await result.current.handleSignOutEverywhere();

    expect(mockToast).toHaveBeenCalledWith({
      title: 'security.sessions.signOutEverywhereFailed',
      variant: 'destructive',
    });
  });

  it('shows no toast when the request succeeds', async () => {
    mockSignOutEverywhere.mockResolvedValue({ error: null });
    const { result } = renderHook(() => useSecuritySettings());

    await result.current.handleSignOutEverywhere();

    expect(mockSignOutEverywhere).toHaveBeenCalledTimes(1);
    expect(mockToast).not.toHaveBeenCalled();
  });
});
