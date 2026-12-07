import { Suspense, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { AnalyticsLoading } from '@/pages/analytics/components/AnalyticsLoading';
import { TransactionsLoading } from '@/common/components/common/TransactionsLoading';
import { RecurringLoading } from '@/pages/recurring/components/RecurringLoading';
import { RouteFallback } from '@/common/components/routing/RouteFallback';
import {
  ActivityView,
  AnalyticsView,
  PlanView,
  TodayView,
} from '@/common/components/routing/lazyRouteModules';
import { isMainTabPath, type MainTabPath } from '@/constants/routes';

const TODAY_TAB = <TodayView />;
const ACTIVITY_TAB = <ActivityView />;
const PLAN_TAB = <PlanView />;
const TRENDS_TAB = <AnalyticsView />;
const TRANSACTIONS_FALLBACK = <TransactionsLoading />;
const RECURRING_FALLBACK = <RecurringLoading />;
const ANALYTICS_FALLBACK = <AnalyticsLoading />;

export const MainTabsLayout = () => {
  const { pathname } = useLocation();
  const [visited, setVisited] = useState<ReadonlySet<MainTabPath>>(
    () => new Set(),
  );
  if (isMainTabPath(pathname) && !visited.has(pathname)) {
    setVisited((previous) => new Set(previous).add(pathname));
  }

  return (
    <>
      <MainTab
        tabPath="/today"
        activePath={pathname}
        visited={visited}
        fallback={TRANSACTIONS_FALLBACK}
        element={TODAY_TAB}
      />
      <MainTab
        tabPath="/activity"
        activePath={pathname}
        visited={visited}
        fallback={TRANSACTIONS_FALLBACK}
        element={ACTIVITY_TAB}
      />
      <MainTab
        tabPath="/plan"
        activePath={pathname}
        visited={visited}
        fallback={RECURRING_FALLBACK}
        element={PLAN_TAB}
      />
      <MainTab
        tabPath="/trends"
        activePath={pathname}
        visited={visited}
        fallback={ANALYTICS_FALLBACK}
        element={TRENDS_TAB}
      />
    </>
  );
};

const MainTab = ({
  tabPath,
  activePath,
  visited,
  fallback,
  element,
}: {
  tabPath: MainTabPath;
  activePath: string;
  visited: ReadonlySet<MainTabPath>;
  fallback: ReactNode;
  element: ReactNode;
}) => {
  if (visited.has(tabPath)) {
    return (
      <div hidden={activePath !== tabPath}>
        <Suspense fallback={<RouteFallback>{fallback}</RouteFallback>}>
          {element}
        </Suspense>
      </div>
    );
  } else {
    return null;
  }
};
