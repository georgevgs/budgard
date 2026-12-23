import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { dataService } from '@/common/api/dataService';
import { useAuth } from '@/common/contexts/AuthContext';
import { useDataActions } from '@/common/contexts/DataContext';
import {
  createLinkChange,
  updateBooksOrNull,
} from '@/common/hooks/dataOps/helpers';
import { useMutationRunner } from '@/common/hooks/dataOps/useMutationRunner';
import type { PlanChange } from '@/pages/plan/utils/planReview';
import type { PlanBooks } from '@/types/BudgetPlan';

export const usePlanReviewOps = () => {
  const { userId } = useAuth();
  const { t } = useTranslation();
  const { setPlanBooks, setRecurringExpenses } = useDataActions();
  const runMutation = useMutationRunner();

  return useMemo(() => {
    const handlePlanReview = (change: PlanChange) => {
      const shown = createShownChange(change, userId);
      const bills = createLinkChange(change.billLinks);
      const show = () => {
        setPlanBooks(shown.apply);
        setRecurringExpenses(bills.apply);
      };

      return runMutation({
        operation: 'reviewFullPlan',
        errorMessage: t('fullPlan.toasts.saveFailed'),
        optimistic: () => {
          show();

          return () => {
            setPlanBooks(shown.undo);
            setRecurringExpenses(bills.undo);
          };
        },
        perform: () => writeChange(change, userId),
      });
    };

    return { handlePlanReview };
  }, [runMutation, setPlanBooks, setRecurringExpenses, t, userId]);
};

// New allocations go first, a bill can only point at one that exists.
const writeChange = async (
  change: PlanChange,
  userId: string,
): Promise<void> => {
  if (0 < change.created.length) {
    await dataService.createAllocations(change.created, userId);
  }
  await Promise.all([
    ...change.updated.map(({ id, amount_minor }) =>
      dataService.updateAllocation({ amount_minor }, id, userId),
    ),
    ...change.billLinks.map((link) =>
      dataService.linkToAllocation(
        'recurring_expenses',
        link.ids,
        link.allocationId,
        userId,
      ),
    ),
  ]);
};

// The change before it is saved, as two updaters. The undo leaves an amount
// alone once something newer has replaced it.
const createShownChange = (change: PlanChange, userId: string) => {
  const createdAt = new Date().toISOString();
  const createdIds = change.created.map((draft) => draft.id);
  const targets = new Map(
    change.updated.map((next) => [next.id, next.amount_minor]),
  );
  const previous = new Map<string, number>();

  return {
    apply: (books: PlanBooks | null) =>
      updateBooksOrNull(books, (current) => ({
        ...current,
        allocations: [
          ...current.allocations
            .filter((item) => false === createdIds.includes(item.id))
            .map((item) => {
              previous.set(item.id, item.amount_minor);

              return {
                ...item,
                amount_minor: targets.get(item.id) ?? item.amount_minor,
              };
            }),
          ...change.created.map((draft) => ({
            ...draft,
            user_id: userId,
            created_at: createdAt,
          })),
        ],
      })),
    undo: (books: PlanBooks | null) =>
      updateBooksOrNull(books, (current) => ({
        ...current,
        allocations: current.allocations
          .filter((item) => false === createdIds.includes(item.id))
          .map((item) => {
            if (targets.get(item.id) === item.amount_minor) {
              return {
                ...item,
                amount_minor: previous.get(item.id) ?? item.amount_minor,
              };
            } else {
              return item;
            }
          }),
      })),
  };
};
