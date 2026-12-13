import { describe, expect, it } from 'vitest';
import { getAnalyticsPhase } from '@/pages/analytics/utils/readiness';

const phase = (overrides: Partial<Parameters<typeof getAnalyticsPhase>[0]>) =>
  getAnalyticsPhase({
    isInitialized: true,
    historyStatus: 'ready',
    isPro: true,
    ...overrides,
  });

describe('getAnalyticsPhase', () => {
  it('is ready once Pro history has loaded', () => {
    expect(phase({})).toBe('ready');
  });

  it.each(['idle', 'loading'] as const)(
    'waits for full history while it is %s',
    (historyStatus) => {
      expect(phase({ historyStatus })).toBe('loading');
    },
  );

  it('offers a retry instead of presenting a failed Pro history as complete', () => {
    expect(phase({ historyStatus: 'error' })).toBe('error');
  });

  it.each(['idle', 'loading', 'error'] as const)(
    'does not make the bounded Free view wait for history that is %s',
    (historyStatus) => {
      expect(phase({ isPro: false, historyStatus })).toBe('ready');
    },
  );

  it('waits for the first read before anything else', () => {
    expect(phase({ isInitialized: false, isPro: false })).toBe('loading');
  });
});
