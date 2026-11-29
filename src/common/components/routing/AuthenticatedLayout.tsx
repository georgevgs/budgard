import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { PullToRefreshIndicator } from '@/common/components/common/PullToRefreshIndicator';
import { NavTabs } from '@/common/components/layout/NavTabs';
import BottomScrim from '@/common/components/layout/BottomScrim/BottomScrim';
import { OnboardingGate } from '@/common/components/onboarding/OnboardingGate';
import { MainTabsLayout } from '@/common/components/routing/MainTabsLayout';
import { UpgradeDialog } from '@/common/components/pro/UpgradeDialog';
import { mainTabPrefetches } from '@/common/components/routing/lazyRouteModules';
import { QuickAddProvider } from '@/common/contexts/QuickAddProvider';
import { formPrefetches } from '@/common/components/layout/lazyFormModules';
import { useOfflineSync } from '@/common/hooks/useOfflineSync';
import { usePageRefresh } from '@/common/components/routing/hooks/usePageRefresh';
import { useCheckoutReturn } from '@/common/components/routing/hooks/useCheckoutReturn';
import { useRouteScrollRestoration } from '@/common/components/routing/hooks/useRouteScrollRestoration';
import { isMainTabPath } from '@/constants/routes';
import { scheduleBackgroundWork } from '@/constants/backgroundWork';
import { SkipToContentLink } from '@/common/components/routing/SkipToContentLink';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useProductMetrics } from '@/common/components/routing/hooks/useProductMetrics';

export const AuthenticatedLayout = () => {
  const { pathname } = useLocation();
  const { isInitialized } = useDataConfig();
  useProductMetrics(pathname, isInitialized);
  useOfflineSync();
  useCheckoutReturn();
  useRouteScrollRestoration();
  const refresh = usePageRefresh(isMainTabPath(pathname));

  useEffect(
    () => scheduleBackgroundWork([...mainTabPrefetches, ...formPrefetches]),
    [],
  );

  return (
    <QuickAddProvider>
      <div className="contents">
        <SkipToContentLink />
        <PullToRefreshIndicator state={refresh} />
        <main
          id="main-content"
          tabIndex={-1}
          className="pull-shell route-transition-content flex-1 pb-(--dock-inset) focus:outline-none"
        >
          <MainTabsLayout />
          <Outlet />
        </main>
        <BottomScrim />
        <NavTabs />
        <UpgradeDialog />
        <OnboardingGate />
      </div>
    </QuickAddProvider>
  );
};
