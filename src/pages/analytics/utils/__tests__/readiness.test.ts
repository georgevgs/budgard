import { describe, expect, it } from 'vitest';
import { isAnalyticsReady } from '@/pages/analytics/utils/readiness';

const ready = (overrides: Partial<Parameters<typeof isAnalyticsReady>[0]>) =>
  isAnalyticsReady({
    isInitialized: true,
    isHistoryLoaded: true,
    isPro: true,
    ...overrides,
  });

describe('isAnalyticsReady', () => {
  it('waits for full history before presenting Pro analytics', () => {
    expect(ready({ isHistoryLoaded: false })).toBe(false);
  });

  it('does not make the bounded Free view wait for full history', () => {
    expect(ready({ isPro: false, isHistoryLoaded: false })).toBe(true);
  });
});
