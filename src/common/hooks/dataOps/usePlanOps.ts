import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dataService } from '@/common/api/dataService';
import { useAuth } from '@/common/contexts/AuthContext';
import {
  useDataActions,
  usePlanBooksOrNull,
} from '@/common/contexts/DataContext';
import { useMutationRunner } from '@/common/hooks/dataOps/useMutationRunner';
import {
  createFundingQueue,
  isSameFunding,
  type FundingKey,
} from '@/common/hooks/dataOps/fundingQueue';
import {
  createLinkChange,
  updateBooksOrNull,
} from '@/common/hooks/dataOps/helpers';
import { starterBooks, type StarterPlan } from '@/pages/plan/utils/starterPlan';
import type {
  BudgetPlan,
  FundingDraft,
  PlanBooks,
  PlanFunding,
} from '@/types/BudgetPlan';

export const usePlanOps = () => {
  const { userId } = useAuth();
  const { t } = useTranslation();
  const books = usePlanBooksOrNull();
  const { setPlanBooks, setCategories, setRecurringExpenses } =
    useDataActions();
  const runMutation = useMutationRunner();
  const [fundingQueue] = useState(createFundingQueue);

  return useMemo(() => {
    const setFundings = (update: (rows: PlanFunding[]) => PlanFunding[]) =>
      setPlanBooks((current) =>
        updateBooksOrNull(current, (present) => ({
          ...present,
          fundings: update(present.fundings),
        })),
      );

    const handlePlanStart = (currency: string, starter: StarterPlan) => {
      const started = starterBooks(currency, starter, userId);
      const bills = createLinkChange(starter.billLinks);
      const categories = createLinkChange(starter.categoryLinks);

      return runMutation({
        operation: 'startFullPlan',
        errorMessage: t('fullPlan.toasts.startFailed'),
        optimistic: () => {
          setPlanBooks(started);
          setRecurringExpenses(bills.apply);
          setCategories(categories.apply);

          return () => {
            setPlanBooks(null);
            setRecurringExpenses(bills.undo);
            setCategories(categories.undo);
          };
        },
        perform: () => writeStarter(currency, starter, userId),
        // A refetch that set out before the plan existed may have cleared it.
        commit: (plan) => {
          setPlanBooks((current) => ({ ...(current ?? started), plan }));
          setRecurringExpenses(bills.apply);
          setCategories(categories.apply);
        },
      });
    };

    const handlePlanUpdate = (
      patch: Partial<Pick<BudgetPlan, 'is_enabled' | 'allowance_period'>>,
    ) =>
      runMutation({
        operation: 'updateFullPlan',
        errorMessage: t('fullPlan.toasts.saveFailed'),
        successHaptic: 'none',
        optimistic: () => {
          setPlanBooks((current) =>
            updateBooksOrNull(current, (present) => ({
              ...present,
              plan: { ...present.plan, ...patch },
            })),
          );

          return () =>
            setPlanBooks((current) =>
              updateBooksOrNull(current, (present) => ({
                ...present,
                plan: { ...present.plan, ...previousPlan(books) },
              })),
            );
        },
        perform: () => dataService.updatePlan(patch, userId),
      });

    const replaceFundings = (keys: FundingKey[], next: PlanFunding[]) =>
      setFundings((rows) => [...withoutFundings(rows, keys), ...next]);

    const writeFundings = (change: FundingChange) => {
      const { operation, successHaptic, keys, next } = change;
      const ticket = {};
      const showStored = () => {
        const settled = fundingQueue.settle(ticket, keys);
        replaceFundings(settled.keys, settled.rows);
      };

      return runMutation({
        operation,
        errorMessage: t('fullPlan.toasts.fundFailed'),
        successHaptic,
        optimistic: () => {
          fundingQueue.start(ticket, keys, fundingsOf(books));
          replaceFundings(keys, next);

          return showStored;
        },
        perform: () => fundingQueue.enqueue(change.write),
        commit: (saved) => {
          fundingQueue.confirm(keys, saved);
          showStored();
        },
      });
    };

    const handleFund = (drafts: FundingDraft[]) =>
      writeFundings({
        operation: 'fundAllocations',
        successHaptic: 'success',
        keys: drafts,
        next: drafts.map(optimisticFunding),
        write: () => dataService.upsertFundings(drafts, userId),
      });

    const handleUnfund = (month: string, allocationIds: string[]) =>
      writeFundings({
        operation: 'unfundAllocations',
        successHaptic: 'none',
        keys: allocationIds.map((id) => ({ allocation_id: id, month })),
        next: [],
        write: async () => {
          await dataService.deleteFundings(allocationIds, month, userId);

          return [];
        },
      });

    return {
      handlePlanStart,
      handlePlanUpdate,
      handleFund,
      handleUnfund,
    };
  }, [
    books,
    fundingQueue,
    runMutation,
    setCategories,
    setPlanBooks,
    setRecurringExpenses,
    t,
    userId,
  ]);
};

// The plan row goes last, a start that fails halfway is never live.
const writeStarter = async (
  currency: string,
  starter: StarterPlan,
  userId: string,
): Promise<BudgetPlan> => {
  await dataService.createAllocations(starter.allocations, userId);
  await Promise.all([
    ...starter.billLinks.map((link) =>
      dataService.linkToAllocation(
        'recurring_expenses',
        link.ids,
        link.allocationId,
        userId,
      ),
    ),
    ...starter.categoryLinks.map((link) =>
      dataService.linkToAllocation(
        'categories',
        link.ids,
        link.allocationId,
        userId,
      ),
    ),
  ]);

  return dataService.createPlan(currency, userId);
};

const previousPlan = (books: PlanBooks | null): Partial<BudgetPlan> => {
  if (null === books) {
    return {};
  } else {
    return books.plan;
  }
};

type FundingChange = {
  operation: string;
  successHaptic: 'success' | 'none';
  keys: FundingKey[];
  next: PlanFunding[];
  write: () => Promise<PlanFunding[]>;
};

const withoutFundings = (
  rows: PlanFunding[],
  drafts: FundingKey[],
): PlanFunding[] =>
  rows.filter((row) =>
    drafts.every((draft) => false === isSameFunding(row, draft)),
  );

const fundingsOf = (books: PlanBooks | null): PlanFunding[] => {
  if (null === books) {
    return [];
  } else {
    return books.fundings;
  }
};

const optimisticFunding = (draft: FundingDraft): PlanFunding => ({
  ...draft,
  id: `temp-${draft.allocation_id}-${draft.month}`,
  user_id: '',
});
