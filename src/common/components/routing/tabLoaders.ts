import { getInitialTabPathOrNull, type MainTabPath } from '@/constants/routes';

export const loadTodayView = () => import('@/pages/today/TodayView');
export const loadActivityView = () => import('@/pages/activity/ActivityView');
export const loadPlanView = () => import('@/pages/plan/PlanView');
export const loadAnalyticsView = () =>
  import('@/pages/analytics/AnalyticsView');
export const loadRecurringExpensesList = () =>
  import('@/pages/recurring/RecurringExpensesList');

const MAIN_TAB_LOADERS: Record<MainTabPath, () => Promise<unknown>> = {
  '/today': loadTodayView,
  '/activity': loadActivityView,
  '/plan': loadPlanView,
  '/trends': loadAnalyticsView,
};

// Starts the module of the tab the first signed-in visit opens, so it loads
// in parallel with the signed-in shell.
export const loadInitialTab = (pathname: string): Promise<unknown> => {
  const tabPath = getInitialTabPathOrNull(pathname);

  if (null !== tabPath) {
    return MAIN_TAB_LOADERS[tabPath]();
  } else {
    return Promise.resolve();
  }
};
