import { beforeEach, describe, expect, it, vi } from 'vitest';

const sentry = vi.hoisted(() => ({
  addIntegration: vi.fn(),
  replayIntegration: vi.fn(() => ({ name: 'Replay' })),
  on: vi.fn(),
}));

vi.mock('@sentry/react', () => ({
  addIntegration: sentry.addIntegration,
  replayIntegration: sentry.replayIntegration,
  getClient: () => ({ on: sentry.on }),
}));

import { initHeavySentryIntegrations } from '@/config/sentryHeavy';
import { scrubRecordingEvent } from '@/config/sentryScrub';

describe('heavy Sentry integrations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('scrubs replay recording events and replay event urls', () => {
    initHeavySentryIntegrations();

    expect(sentry.replayIntegration).toHaveBeenCalledWith(
      expect.objectContaining({ beforeAddRecordingEvent: scrubRecordingEvent }),
    );
    expect(sentry.on).toHaveBeenCalledWith(
      'preprocessEvent',
      expect.any(Function),
    );
  });
});
