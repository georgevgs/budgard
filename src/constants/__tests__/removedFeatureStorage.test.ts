import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRemovedFeatureStorage } from '@/constants/removedFeatureStorage';

const USER_ID = 'user-123';

const REMOVED_KEYS = [
  'budgard_app_lock',
  'budgard_unlock_credential',
  `today-layout:${USER_ID}`,
  `today-layout-sync-pending:${USER_ID}`,
  `budgard-active-financial-space:${USER_ID}`,
  `budgard_weekly_recap_dismissed:${USER_ID}`,
];

const LIVE_KEYS = [
  'budgard-data-snapshot',
  'budgard-subscription-snapshot',
  'budgard-upgrade-intent',
  'sb-project-auth-token',
  'theme',
  'i18nextLng',
];

beforeEach(() => {
  localStorage.clear();
});

describe('clearRemovedFeatureStorage', () => {
  it('removes every key a removed feature wrote, including the PIN hash', () => {
    REMOVED_KEYS.forEach((key) => localStorage.setItem(key, 'x'));

    clearRemovedFeatureStorage();

    REMOVED_KEYS.forEach((key) => {
      expect(localStorage.getItem(key)).toBeNull();
    });
  });

  it('leaves every live key alone', () => {
    LIVE_KEYS.forEach((key) => localStorage.setItem(key, 'x'));
    REMOVED_KEYS.forEach((key) => localStorage.setItem(key, 'x'));

    clearRemovedFeatureStorage();

    LIVE_KEYS.forEach((key) => {
      expect(localStorage.getItem(key)).toBe('x');
    });
  });

  it('does not throw when storage refuses the removal', () => {
    localStorage.setItem('budgard_app_lock', 'x');
    const spy = vi
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(() => {
        throw new Error('denied');
      });

    expect(() => clearRemovedFeatureStorage()).not.toThrow();

    spy.mockRestore();
  });
});
