import { captureException } from '@/config/sentry';
import { dataService } from '@/common/api/dataService';
import type { DataSession } from '@/common/hooks/data/dataSession';
import {
  keepPendingWrites,
  replaceRecentWindow,
} from '@/common/contexts/dataContextHelpers';
import { withLocalWrites } from '@/common/hooks/data/localWrites';
import { readPendingWrites } from '@/constants/offlineQueue';
import { getRecentCutoff } from '@/constants/dataCache';

export const refreshTransactions = (
  session: DataSession,
  type: 'expenses' | 'incomes',
): Promise<void> => {
  return runRefresh(session, `refresh ${type}`, async () => {
    const recentCutoff = getRecentCutoff();
    const includesFullHistory = 'ready' === session.historyStatus;
    let sinceDate: string | undefined;
    if (!includesFullHistory) {
      sinceDate = recentCutoff;
    }
    let getRows = dataService.getExpenses;
    let setRows = session.setters.setExpenses;
    if (type === 'incomes') {
      getRows = dataService.getIncomes;
      setRows = session.setters.setIncomes;
    }
    const writeMark = session.localWrites.mark();
    const rows = await getRows(session.userId, undefined, sinceDate);
    const pending = await readPendingWrites();
    if (!session.isActive) {
      return;
    }
    if (includesFullHistory) {
      setRows((previous) =>
        keepPendingWrites(
          previous,
          rows,
          withLocalWrites(
            pending,
            session.localWrites.idsSince(writeMark),
            previous,
          ),
        ),
      );

      return;
    }
    setRows((prev) =>
      keepPendingWrites(
        prev,
        replaceRecentWindow(prev, rows, recentCutoff),
        withLocalWrites(pending, session.localWrites.idsSince(writeMark), prev),
      ),
    );
  });
};

const runRefresh = async (
  session: DataSession,
  context: string,
  load: () => Promise<void>,
): Promise<void> => {
  if (!session.isActive) {
    return;
  }
  try {
    await load();
  } catch (error) {
    if (!session.isActive) {
      return;
    }
    captureException(error, { tags: { context } });
    console.error(`Failed to ${context}:`, error);
    const { t, toast } = session.getFeedback();
    toast({
      title: t('common.error'),
      description: t('common.refreshFailed'),
      variant: 'destructive',
      action: {
        label: t('common.tryAgain'),
        onClick: () => {
          void runRefresh(session, context, load);
        },
      },
    });
  }
};
