import { lazyWithRetry } from '@/constants/lazyWithRetry';

export const TodayView = lazyWithRetry(() => import('@/pages/today/TodayView'));
export const ActivityView = lazyWithRetry(
  () => import('@/pages/activity/ActivityView'),
);
export const PlanView = lazyWithRetry(() => import('@/pages/plan/PlanView'));
export const AnalyticsView = lazyWithRetry(
  () => import('@/pages/analytics/AnalyticsView'),
);
export const RecurringExpensesList = lazyWithRetry(
  () => import('@/pages/recurring/RecurringExpensesList'),
);
export const TransactionDetailView = lazyWithRetry(
  () => import('@/pages/transaction/TransactionDetailView'),
);
export const SettingsView = lazyWithRetry(
  () => import('@/pages/settings/SettingsView'),
);
export const ReviewQueueView = lazyWithRetry(
  () => import('@/pages/review/ReviewQueueView'),
);
export const LandingPage = lazyWithRetry(
  () => import('@/pages/landing/LandingPage'),
);
export const PrivacyPage = lazyWithRetry(
  () => import('@/pages/legal/PrivacyPage'),
);
export const TermsPage = lazyWithRetry(() => import('@/pages/legal/TermsPage'));
export const ContactPage = lazyWithRetry(
  () => import('@/pages/legal/ContactPage'),
);
export const OnboardingFlow = lazyWithRetry(
  () => import('@/common/components/onboarding/OnboardingFlow'),
);

export const mainTabPrefetches = [
  () => import('@/pages/today/TodayView'),
  () => import('@/pages/activity/ActivityView'),
  () => import('@/pages/plan/PlanView'),
  () => import('@/pages/recurring/RecurringExpensesList'),
  () => import('@/pages/analytics/AnalyticsView'),
];
