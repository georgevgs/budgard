import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { dataService } from '@/common/api/dataService';
import { useAuth } from '@/common/contexts/AuthContext';
import {
  useDataActions,
  usePlanBooksOrNull,
} from '@/common/contexts/DataContext';
import { useMutationRunner } from '@/common/hooks/dataOps/useMutationRunner';
import { updateBooksOrNull } from '@/common/hooks/dataOps/helpers';
import type { StarterPlan } from '@/pages/plan/utils/starterPlan';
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
  const { setPlanBooks, refreshData } = useDataActions();
  const runMutation = useMutationRunner();

  return useMemo(() => {
    const setFundings = (update: (rows: PlanFunding[]) => PlanFunding[]) =>
      setPlanBooks((current) =>
        updateBooksOrNull(current, (present) => ({
          ...present,
          fundings: update(present.fundings),
        })),
      );

    const handlePlanStart = (currency: string, starter: StarterPlan) =>
      runMutation({
        operation: 'startFullPlan',
        errorMessage: t('fullPlan.toasts.startFailed'),
        perform: async () => {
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
        },
        commit: () => refreshData(),
      });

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

    const handleFund = (drafts: FundingDraft[]) => {
      const previous = matchingFundings(books, drafts);

      return runMutation({
        operation: 'fundAllocations',
        errorMessage: t('fullPlan.toasts.fundFailed'),
        optimistic: () => {
          setFundings((rows) => [
            ...withoutFundings(rows, drafts),
            ...drafts.map(optimisticFunding),
          ]);

          return () =>
            setFundings((rows) => [
              ...withoutFundings(rows, drafts),
              ...previous,
            ]);
        },
        perform: () => dataService.upsertFundings(drafts, userId),
        commit: (saved) =>
          setFundings((rows) => [...withoutFundings(rows, saved), ...saved]),
      });
    };

    const handleUnfund = (draft: FundingDraft) => {
      const previous = matchingFundings(books, [draft]);

      return runMutation({
        operation: 'unfundAllocation',
        errorMessage: t('fullPlan.toasts.fundFailed'),
        successHaptic: 'none',
        optimistic: () => {
          setFundings((rows) => withoutFundings(rows, [draft]));

          return () => setFundings((rows) => [...rows, ...previous]);
        },
        perform: () =>
          dataService.deleteFunding(draft.allocation_id, draft.month, userId),
      });
    };

    return {
      handlePlanStart,
      handlePlanUpdate,
      handleFund,
      handleUnfund,
    };
  }, [books, refreshData, runMutation, setPlanBooks, t, userId]);
};

const previousPlan = (books: PlanBooks | null): Partial<BudgetPlan> => {
  if (null === books) {
    return {};
  } else {
    return books.plan;
  }
};

const isSameFunding = (left: FundingDraft, right: FundingDraft): boolean =>
  left.allocation_id === right.allocation_id && left.month === right.month;

const withoutFundings = (
  rows: PlanFunding[],
  drafts: FundingDraft[],
): PlanFunding[] =>
  rows.filter((row) =>
    drafts.every((draft) => false === isSameFunding(row, draft)),
  );

const matchingFundings = (
  books: PlanBooks | null,
  drafts: FundingDraft[],
): PlanFunding[] => {
  if (null === books) {
    return [];
  } else {
    return books.fundings.filter((row) =>
      drafts.some((draft) => isSameFunding(row, draft)),
    );
  }
};

const optimisticFunding = (draft: FundingDraft): PlanFunding => ({
  ...draft,
  id: `temp-${draft.allocation_id}-${draft.month}`,
  user_id: '',
});
