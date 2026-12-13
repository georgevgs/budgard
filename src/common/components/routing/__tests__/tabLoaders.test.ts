import { describe, it, expect, vi } from 'vitest';
import { loadInitialTab } from '@/common/components/routing/tabLoaders';

vi.mock('@/pages/today/TodayView', () => ({ default: 'today-view' }));
vi.mock('@/pages/activity/ActivityView', () => ({ default: 'activity-view' }));
vi.mock('@/pages/plan/PlanView', () => ({ default: 'plan-view' }));
vi.mock('@/pages/analytics/AnalyticsView', () => ({
  default: 'analytics-view',
}));

describe('loadInitialTab', () => {
  it.each([
    ['/', 'today-view'],
    ['/today', 'today-view'],
    ['/expenses', 'today-view'],
    ['/activity', 'activity-view'],
    ['/income', 'activity-view'],
    ['/plan', 'plan-view'],
    ['/trends', 'analytics-view'],
    ['/analytics', 'analytics-view'],
  ])('loads the module for %s', async (pathname, marker) => {
    expect(await loadInitialTab(pathname)).toMatchObject({ default: marker });
  });

  it('loads nothing for a path that is not a tab', async () => {
    expect(await loadInitialTab('/settings')).toBeUndefined();
  });
});
