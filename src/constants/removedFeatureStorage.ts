// Keys written by features removed on 2026-11-29. The ones that belong to a
// user carry a ":<userId>" suffix, so every entry is matched as a prefix.
const REMOVED_KEY_PREFIXES = [
  'budgard_app_lock',
  'budgard_unlock_credential',
  'today-layout',
  'budgard-active-financial-space',
  'budgard_weekly_recap_dismissed',
];

export const clearRemovedFeatureStorage = (): void => {
  try {
    Object.keys(localStorage)
      .filter(isRemovedFeatureKey)
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // localStorage unavailable, nothing to clear.
  }
};

const isRemovedFeatureKey = (key: string): boolean =>
  REMOVED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
