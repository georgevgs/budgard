import { addIntegration, getClient, replayIntegration } from '@sentry/react';
import { scrubRecordingEvent, scrubReplayUrls } from '@/config/sentryScrub';

export const initHeavySentryIntegrations = () => {
  // These are the SDK defaults today. They are spelled out so a future default
  // change cannot start recording balances, amounts or receipt images.
  addIntegration(
    replayIntegration({
      maskAllText: true,
      maskAllInputs: true,
      blockAllMedia: true,
      beforeAddRecordingEvent: scrubRecordingEvent,
    }),
  );

  const client = getClient();
  if (undefined !== client) {
    client.on('preprocessEvent', (event) => scrubReplayUrls(event));
  }
};
