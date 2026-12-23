import { Suspense, useMemo, type ReactNode } from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { TransactionsLoading } from '@/common/components/common/TransactionsLoading';
import { RecurringLoading } from '@/pages/recurring/components/RecurringLoading';
import { RouteFallback } from '@/common/components/routing/RouteFallback';
import {
  CatchAllRedirect,
  LegacyRedirect,
  PrivateRoute,
  PublicLayout,
  PublicRoute,
} from '@/common/components/routing/RouteGuards';
import {
  ContactPage,
  PrivacyPage,
  PaydayView,
  StartPlanView,
  ReviewPlanView,
  RecurringExpensesList,
  ReviewQueueView,
  SettingsView,
  TermsPage,
  TransactionDetailView,
} from '@/common/components/routing/lazyRouteModules';
import { LEGACY_TAB_REDIRECTS, MAIN_TAB_PATHS } from '@/constants/routes';
import { SettingsLoading } from '@/pages/settings/components/SettingsLoading';

export const AppRouteTree = () => {
  const routes = useMemo(() => buildRoutes(), []);

  return useRoutes(routes);
};

const withFallback = (element: ReactNode, fallback: ReactNode) => (
  <Suspense fallback={<RouteFallback>{fallback}</RouteFallback>}>
    {element}
  </Suspense>
);

const buildRoutes = (): RouteObject[] => [
  { path: '/', element: <PublicRoute /> },
  {
    path: '/privacy',
    element: (
      <PublicLayout>
        <PrivacyPage />
      </PublicLayout>
    ),
  },
  {
    path: '/terms',
    element: (
      <PublicLayout>
        <TermsPage />
      </PublicLayout>
    ),
  },
  {
    path: '/contact',
    element: (
      <PublicLayout>
        <ContactPage />
      </PublicLayout>
    ),
  },
  {
    element: <PrivateRoute />,
    children: [
      ...MAIN_TAB_PATHS.map((path) => ({ path })),
      ...LEGACY_TAB_REDIRECTS.map((redirect) => ({
        path: redirect.from,
        element: <LegacyRedirect to={redirect.to} />,
      })),
      {
        path: '/t/:id',
        element: withFallback(
          <TransactionDetailView />,
          <TransactionsLoading />,
        ),
      },
      {
        path: '/recurring',
        element: withFallback(<RecurringExpensesList />, <RecurringLoading />),
      },
      {
        path: '/plan/payday',
        element: withFallback(<PaydayView />, <TransactionsLoading />),
      },
      {
        path: '/plan/start',
        element: withFallback(<StartPlanView />, <TransactionsLoading />),
      },
      {
        path: '/plan/review',
        element: withFallback(<ReviewPlanView />, <TransactionsLoading />),
      },
      {
        path: '/settings/:section?',
        element: withFallback(<SettingsView />, <SettingsLoading />),
      },
      {
        path: '/review',
        element: withFallback(<ReviewQueueView />, <TransactionsLoading />),
      },
    ],
  },
  { path: '*', element: <CatchAllRedirect /> },
];
