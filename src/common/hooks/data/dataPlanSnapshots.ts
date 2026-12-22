import { captureException } from '@/config/sentry';
import { dataService } from '@/common/api/dataService';
import type { DataSession } from '@/common/hooks/data/dataSession';
import { updateBooksOrNull } from '@/common/hooks/dataOps/helpers';
import type { PlanLedger } from '@/constants/budgetPlan';
import { staleSnapshots } from '@/constants/planReport';
import type { PlanBooks, SnapshotDraft } from '@/types/BudgetPlan';

type FetchedRows = Omit<PlanLedger, keyof PlanBooks>;

// Closes the months that ended since the last visit. It runs on rows the
// server just returned, a cached copy could freeze a plan that has changed.
export const syncPlanSnapshots = async (
  session: DataSession,
  books: PlanBooks | null,
  rows: FetchedRows,
): Promise<void> => {
  const drafts = draftsFor(books, rows);
  if (0 < drafts.length) {
    try {
      const saved = await dataService.upsertSnapshots(drafts, session.userId);
      const months = saved.map((snapshot) => snapshot.month);
      session.setters.setPlanBooks((current) =>
        updateBooksOrNull(current, (present) => ({
          ...present,
          snapshots: [
            ...present.snapshots.filter(
              (snapshot) => false === months.includes(snapshot.month),
            ),
            ...saved,
          ],
        })),
      );
    } catch (error) {
      // The next fetch tries again, nothing on screen depends on it.
      captureException(error, { tags: { context: 'syncPlanSnapshots' } });
    }
  }
};

const draftsFor = (
  books: PlanBooks | null,
  rows: FetchedRows,
): SnapshotDraft[] => {
  if (null !== books && books.plan.is_enabled) {
    return staleSnapshots({ ...books, ...rows }, new Date());
  } else {
    return [];
  }
};
