const ONBOARDED_KEY = 'budgard_onboarded';
const ONBOARDING_STARTED_KEY = 'budgard_onboarding_started';
const ONBOARDING_STEP_KEY = 'budgard_onboarding_step';
const ONBOARDING_SEQUENCE_KEY = 'budgard_onboarding_sequence';
const CURRENT_SEQUENCE = 'categories-no-intro';
const CATEGORIES_FIRST_SEQUENCE = 'categories-first';

const FIRST_STEP = 0;
// Categories, first expense, budget.
const CURRENT_STEPS = [0, 1, 2];
// Earlier orders opened on a welcome step that no longer exists.
const CATEGORIES_FIRST_STEPS = [0, 0, 1, 2];
const EXPENSE_FIRST_STEPS = [0, 1, 0, 2];

export const readOnboardingStep = (userId: string): number => {
  const stored = Number(
    localStorage.getItem(scopedKey(ONBOARDING_STEP_KEY, userId)),
  );
  const sequence = localStorage.getItem(
    scopedKey(ONBOARDING_SEQUENCE_KEY, userId),
  );

  return mapStoredStep(stored, sequence);
};

// A flow already in progress keeps its place when the steps change order.
const mapStoredStep = (stored: number, sequence: string | null): number => {
  if (CURRENT_SEQUENCE === sequence) {
    return stepFromOrder(CURRENT_STEPS, stored);
  } else if (CATEGORIES_FIRST_SEQUENCE === sequence) {
    return stepFromOrder(CATEGORIES_FIRST_STEPS, stored);
  } else {
    return stepFromOrder(EXPENSE_FIRST_STEPS, stored);
  }
};

const stepFromOrder = (order: number[], stored: number): number => {
  if (Number.isInteger(stored) && 0 <= stored && stored < order.length) {
    return order[stored];
  } else {
    return FIRST_STEP;
  }
};

export const startOnboarding = (userId: string): boolean => {
  if (!userId) {
    return false;
  }
  const wasStarted =
    localStorage.getItem(scopedKey(ONBOARDING_STARTED_KEY, userId)) === 'true';
  localStorage.setItem(scopedKey(ONBOARDING_STARTED_KEY, userId), 'true');
  localStorage.setItem(
    scopedKey(ONBOARDING_SEQUENCE_KEY, userId),
    CURRENT_SEQUENCE,
  );

  return !wasStarted;
};

export const saveOnboardingStep = (userId: string, step: number): void => {
  if (!userId) {
    return;
  }
  localStorage.setItem(scopedKey(ONBOARDING_STEP_KEY, userId), String(step));
  localStorage.setItem(
    scopedKey(ONBOARDING_SEQUENCE_KEY, userId),
    CURRENT_SEQUENCE,
  );
};

export const completeOnboarding = (userId: string): void => {
  if (!userId) {
    return;
  }
  localStorage.setItem(scopedKey(ONBOARDED_KEY, userId), 'true');
  localStorage.removeItem(scopedKey(ONBOARDING_STARTED_KEY, userId));
  localStorage.removeItem(scopedKey(ONBOARDING_STEP_KEY, userId));
  localStorage.removeItem(scopedKey(ONBOARDING_SEQUENCE_KEY, userId));
};

export const shouldShowOnboarding = (
  userId: string,
  isInitialized: boolean,
  expenseCount: number,
  categoryCount: number,
  monthlyBudget: number | null,
): boolean => {
  if (!userId || !isInitialized) {
    return false;
  }
  if (localStorage.getItem(scopedKey(ONBOARDED_KEY, userId)) === 'true') {
    return false;
  }
  // Once a fresh user starts, setup remains resumable even though saving a
  // budget or category means the account is no longer technically empty.
  if (
    localStorage.getItem(scopedKey(ONBOARDING_STARTED_KEY, userId)) === 'true'
  ) {
    return true;
  }

  return expenseCount === 0 && categoryCount === 0 && monthlyBudget === null;
};

const scopedKey = (key: string, userId: string): string => `${key}:${userId}`;
