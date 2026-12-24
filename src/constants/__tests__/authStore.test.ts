import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// We need to control the Supabase mock before authStore initializes.
// The module reads localStorage + sets up onAuthStateChange at import time.

let authChangeCallback: ((event: string, session: unknown) => void) | null =
  null;
const mockRefreshSession = vi.fn();

vi.mock('@/config/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(
        (cb: (event: string, session: unknown) => void) => {
          authChangeCallback = cb;

          return { data: { subscription: { unsubscribe: vi.fn() } } };
        },
      ),
      refreshSession: (...args: unknown[]) => mockRefreshSession(...args),
    },
  },
}));

describe('authStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('exports subscribe and getSnapshot', async () => {
    const { authStore } = await import('@/constants/authStore');
    expect(typeof authStore.subscribe).toBe('function');
    expect(typeof authStore.getSnapshot).toBe('function');
    expect(typeof authStore.getServerSnapshot).toBe('function');
  });

  it('getServerSnapshot returns null session with loading true', async () => {
    const { authStore } = await import('@/constants/authStore');
    const snapshot = authStore.getServerSnapshot();
    expect(snapshot.session).toBeNull();
    expect(snapshot.isLoading).toBe(true);
  });

  it('subscribe returns an unsubscribe function', async () => {
    const { authStore } = await import('@/constants/authStore');
    const listener = vi.fn();
    const unsubscribe = authStore.subscribe(listener);
    expect(typeof unsubscribe).toBe('function');
    unsubscribe();
  });

  it('notifies listeners when session changes via auth state change', async () => {
    const { authStore } = await import('@/constants/authStore');
    const listener = vi.fn();
    authStore.subscribe(listener);

    const session = {
      user: { id: 'u1' },
      access_token: 'tok',
      refresh_token: 'ref',
    };
    authChangeCallback?.('SIGNED_IN', session);

    expect(listener).toHaveBeenCalled();
    expect(authStore.getSnapshot().session).toBeTruthy();
  });

  it('attempts recovery on spurious SIGNED_OUT (iOS PWA)', async () => {
    // First sign in to establish a last known session
    const session = {
      user: { id: 'u1' },
      access_token: 'tok',
      refresh_token: 'ref-token',
    };
    authChangeCallback?.('SIGNED_IN', session);

    // Now simulate spurious SIGNED_OUT
    authChangeCallback?.('SIGNED_OUT', null);

    // Should NOT immediately sign out — starts recovery timer
    const { authStore } = await import('@/constants/authStore');
    // Snapshot should still have the previous session (held during recovery)
    const snap = authStore.getSnapshot();
    expect(snap.session).toBeTruthy();

    // Simulate successful recovery
    const newSession = {
      user: { id: 'u1' },
      access_token: 'new-tok',
      refresh_token: 'new-ref',
    };
    mockRefreshSession.mockResolvedValue({
      data: { session: newSession },
      error: null,
    });

    // Advance past 2s recovery timer
    await vi.advanceTimersByTimeAsync(2000);

    expect(mockRefreshSession).toHaveBeenCalledWith({
      refresh_token: 'ref-token',
    });
  });

  it('signs out after failed recovery', async () => {
    const session = {
      user: { id: 'u1' },
      access_token: 'tok',
      refresh_token: 'ref-token',
    };
    authChangeCallback?.('SIGNED_IN', session);

    // Spurious SIGNED_OUT
    authChangeCallback?.('SIGNED_OUT', null);

    mockRefreshSession.mockResolvedValue({
      data: { session: null },
      error: { message: 'expired' },
    });

    const { authStore } = await import('@/constants/authStore');
    await vi.advanceTimersByTimeAsync(2000);

    // After failed recovery, session should be null
    expect(authStore.getSnapshot().session).toBeNull();
  });

  it('markIntentionalSignOut prevents recovery attempt', async () => {
    const { markIntentionalSignOut, authStore } =
      await import('@/constants/authStore');

    const session = {
      user: { id: 'u1' },
      access_token: 'tok',
      refresh_token: 'ref',
    };
    authChangeCallback?.('SIGNED_IN', session);

    // Mark intentional before signing out
    markIntentionalSignOut();
    authChangeCallback?.('SIGNED_OUT', null);

    // Should immediately sign out without recovery attempt
    await vi.advanceTimersByTimeAsync(3000);
    expect(mockRefreshSession).not.toHaveBeenCalled();
    expect(authStore.getSnapshot().session).toBeNull();
  });

  describe('local snapshots', () => {
    const DATA_KEY = 'budgard-data-snapshot';
    const SUBSCRIPTION_KEY = 'budgard-subscription-snapshot';

    const seedSnapshots = () => {
      localStorage.setItem(DATA_KEY, '{"expenses":[]}');
      localStorage.setItem(SUBSCRIPTION_KEY, '{"plan":"pro"}');
    };

    const emitAuthChange = (event: string, session: unknown) => {
      if (null !== authChangeCallback) {
        authChangeCallback(event, session);
      }
    };

    const signIn = () => {
      emitAuthChange('SIGNED_IN', {
        user: { id: 'u1' },
        access_token: 'tok',
        refresh_token: 'ref-token',
      });
    };

    it('removes both snapshots on an intentional sign out', async () => {
      const { markIntentionalSignOut } = await import('@/constants/authStore');
      signIn();
      seedSnapshots();

      markIntentionalSignOut();
      emitAuthChange('SIGNED_OUT', null);

      expect(localStorage.getItem(DATA_KEY)).toBeNull();
      expect(localStorage.getItem(SUBSCRIPTION_KEY)).toBeNull();
    });

    it('keeps the session and both snapshots when the refresh never reached the server', async () => {
      const { authStore } = await import('@/constants/authStore');
      const stored = {
        user: { id: 'u1' },
        access_token: 'expired',
        refresh_token: 'ref-token',
      };
      localStorage.setItem('sb-test-auth-token', JSON.stringify(stored));
      seedSnapshots();

      emitAuthChange('INITIAL_SESSION', null);

      expect(authStore.getSnapshot()).toEqual({
        session: stored,
        isLoading: false,
      });
      expect(localStorage.getItem(DATA_KEY)).not.toBeNull();
      expect(localStorage.getItem(SUBSCRIPTION_KEY)).not.toBeNull();
    });

    it('removes both snapshots when the recovery refresh fails', async () => {
      signIn();
      seedSnapshots();
      emitAuthChange('SIGNED_OUT', null);
      mockRefreshSession.mockResolvedValue({
        data: { session: null },
        error: { message: 'expired' },
      });

      await vi.advanceTimersByTimeAsync(2000);

      expect(localStorage.getItem(DATA_KEY)).toBeNull();
      expect(localStorage.getItem(SUBSCRIPTION_KEY)).toBeNull();
    });

    it('removes both snapshots when the recovery refresh rejects', async () => {
      signIn();
      seedSnapshots();
      emitAuthChange('SIGNED_OUT', null);
      mockRefreshSession.mockRejectedValue(new Error('network'));

      await vi.advanceTimersByTimeAsync(2000);

      expect(localStorage.getItem(DATA_KEY)).toBeNull();
      expect(localStorage.getItem(SUBSCRIPTION_KEY)).toBeNull();
    });

    it('keeps both snapshots when the recovery refresh succeeds', async () => {
      signIn();
      seedSnapshots();
      emitAuthChange('SIGNED_OUT', null);
      mockRefreshSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'u1' },
            access_token: 'new-tok',
            refresh_token: 'new-ref',
          },
        },
        error: null,
      });

      await vi.advanceTimersByTimeAsync(2000);

      expect(localStorage.getItem(DATA_KEY)).not.toBeNull();
      expect(localStorage.getItem(SUBSCRIPTION_KEY)).not.toBeNull();
    });
  });
});
