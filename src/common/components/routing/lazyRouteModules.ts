import { lazyWithRetry } from '@/constants/lazyWithRetry';
import {
  loadActivityView,
  loadAnalyticsView,
  loadPlanView,
  loadRecurringExpensesList,
  loadTodayView,
} from '@/common/components/routing/tabLoaders';

export {
  ContactPage,
  LandingPage,
  PrivacyPage,
  TermsPage,
} from '@/common/components/routing/publicPages';

export const TodayView = lazyWithRetry(loadTodayView);
export const ActivityView = lazyWithRetry(loadActivityView);
export const PlanView = lazyWithRetry(loadPlanView);
export const AnalyticsView = lazyWithRetry(loadAnalyticsView);
export const RecurringExpensesList = lazyWithRetry(loadRecurringExpensesList);
export const PaydayView = lazyWithRetry(
  () => import('@/pages/plan/PaydayView'),
);
export const StartPlanView = lazyWithRetry(
  () => import('@/pages/plan/StartPlanView'),
);
export const ReviewPlanView = lazyWithRetry(
  () => import('@/pages/plan/ReviewPlanView'),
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
export const OnboardingFlow = lazyWithRetry(
  () => import('@/common/components/onboarding/OnboardingFlow'),
);

export const mainTabPrefetches = [
  loadTodayView,
  loadActivityView,
  loadPlanView,
  loadRecurringExpensesList,
  loadAnalyticsView,
];
