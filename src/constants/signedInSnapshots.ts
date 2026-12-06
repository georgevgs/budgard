export const DATA_SNAPSHOT_KEY = 'budgard-data-snapshot';
export const SUBSCRIPTION_SNAPSHOT_KEY = 'budgard-subscription-snapshot';

// The auth store calls this from the startup bundle, so this module imports
// nothing. The cache modules that write the snapshots pull in date-fns.
export const clearSignedInSnapshots = (): void => {
  try {
    localStorage.removeItem(DATA_SNAPSHOT_KEY);
    localStorage.removeItem(SUBSCRIPTION_SNAPSHOT_KEY);
  } catch {
    // localStorage unavailable, nothing to clear.
  }
};
