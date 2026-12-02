import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadSubscriptionSnapshotOrNull,
  saveSubscriptionSnapshot,
} from '@/constants/subscriptionCache';
import type { Subscription } from '@/types/Subscription';

const PRO = {
  user_id: 'u1',
  status: 'active',
  stripe_subscription_id: 'sub_1',
} as unknown as Subscription;

describe('subscriptionCache', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('knows nothing before the first fetch', () => {
    expect(loadSubscriptionSnapshotOrNull('u1')).toBeNull();
  });

  it('remembers a free tier as known, not as missing', () => {
    saveSubscriptionSnapshot('u1', null);

    expect(loadSubscriptionSnapshotOrNull('u1')).toEqual({
      subscription: null,
    });
  });

  it('remembers a Pro row', () => {
    saveSubscriptionSnapshot('u1', PRO);

    expect(loadSubscriptionSnapshotOrNull('u1')).toEqual({ subscription: PRO });
  });

  it('never hands one account another account tier', () => {
    saveSubscriptionSnapshot('u1', null);

    expect(loadSubscriptionSnapshotOrNull('u2')).toBeNull();
  });
});
