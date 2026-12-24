import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lazyWithRetry } from '@/constants/lazyWithRetry';

const mockLocation = {
  pathname: '/settings',
  href: 'https://app.test/settings',
  replace: vi.fn(),
  assign: vi.fn(),
};

type LazyInternals = {
  _init: (payload: unknown) => unknown;
  _payload: unknown;
};

const startFailedLoad = () => {
  const component = lazyWithRetry<unknown>(() =>
    Promise.reject(new Error('no chunk')),
  );
  const { _init, _payload } = component as unknown as LazyInternals;
  try {
    _init(_payload);
  } catch {
    // React.lazy throws the pending promise, the load has started.
  }
};

beforeEach(() => {
  Object.defineProperty(window, 'location', {
    value: mockLocation,
    configurable: true,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('lazyWithRetry', () => {
  it('returns a lazy component', () => {
    const FakeComponent = () => null;
    const result = lazyWithRetry(() =>
      Promise.resolve({ default: FakeComponent as never }),
    );
    // React.lazy returns an object with $$typeof Symbol
    expect(result).toBeDefined();
    expect(result.$$typeof).toBeDefined();
  });

  it('opens the reset page when the server answers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));

    startFailedLoad();

    await vi.waitFor(() => {
      expect(mockLocation.replace).toHaveBeenCalledWith(
        '/reset.html?from=%2Fsettings',
      );
    });
  });

  it('stays in the app offline and reloads the screen on reconnect', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', mockFetch);

    startFailedLoad();
    await vi.waitFor(() => expect(mockFetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockLocation.replace).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('online'));

    await vi.waitFor(() => {
      expect(mockLocation.assign).toHaveBeenCalledWith(mockLocation.href);
    });
  });
});
