import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { dataService } from '@/common/api/dataService';
import { useAuth } from '@/common/contexts/AuthContext';
import { useDataActions } from '@/common/contexts/DataContext';
import { updateBooksOrNull } from '@/common/hooks/dataOps/helpers';
import { useMutationRunner } from '@/common/hooks/dataOps/useMutationRunner';
import type {
  AllocationDraft,
  PaymentSource,
  PlanAllocation,
} from '@/types/BudgetPlan';

export type AllocationSave = {
  id: string;
  isNew: boolean;
  draft: AllocationDraft;
  // A source typed into the form that does not exist yet.
  newSourceName: string | null;
  categoryIds: string[];
  billIds: string[];
  removedCategoryIds: string[];
  removedBillIds: string[];
};

export const useAllocationOps = () => {
  const { userId } = useAuth();
  const { t } = useTranslation();
  const { setPlanBooks, setCategories, setRecurringExpenses } =
    useDataActions();
  const runMutation = useMutationRunner();

  return useMemo(() => {
    const handleAllocationSave = (save: AllocationSave) =>
      runMutation({
        operation: 'saveAllocation',
        errorMessage: t('fullPlan.toasts.saveFailed'),
        // A retry could add the typed payment source a second time.
        isRetryable: null === save.newSourceName,
        perform: async () => {
          const source = await createSourceOrNull(save.newSourceName, userId);
          const allocation = await writeAllocation(save, source, userId);
          await writeLinks(save, userId);

          return { source, allocation };
        },
        commit: ({ source, allocation }) => {
          setPlanBooks((books) =>
            updateBooksOrNull(books, (current) => ({
              ...current,
              sources: [...current.sources, ...presentOnly(source)],
              allocations: [
                ...current.allocations.filter(
                  (item) => item.id !== allocation.id,
                ),
                allocation,
              ].sort((left, right) => left.position - right.position),
            })),
          );
          setCategories((rows) =>
            relink(rows, save.id, save.categoryIds, save.removedCategoryIds),
          );
          setRecurringExpenses((rows) =>
            relink(rows, save.id, save.billIds, save.removedBillIds),
          );
        },
      });

    const handleAllocationArchive = (allocation: PlanAllocation) =>
      runMutation({
        operation: 'archiveAllocation',
        errorMessage: t('fullPlan.toasts.saveFailed'),
        perform: () =>
          dataService.updateAllocation(
            { is_archived: true },
            allocation.id,
            userId,
          ),
        commit: (saved) =>
          setPlanBooks((books) =>
            updateBooksOrNull(books, (current) => ({
              ...current,
              allocations: current.allocations.map((item) => {
                if (item.id === saved.id) {
                  return saved;
                } else {
                  return item;
                }
              }),
            })),
          ),
      });

    return { handleAllocationSave, handleAllocationArchive };
  }, [
    runMutation,
    setCategories,
    setPlanBooks,
    setRecurringExpenses,
    t,
    userId,
  ]);
};

const createSourceOrNull = (
  name: string | null,
  userId: string,
): Promise<PaymentSource | null> => {
  if (null === name) {
    return Promise.resolve(null);
  } else {
    return dataService.createPaymentSource(name, userId);
  }
};

const presentOnly = (source: PaymentSource | null): PaymentSource[] => {
  if (null === source) {
    return [];
  } else {
    return [source];
  }
};

const writeAllocation = async (
  save: AllocationSave,
  source: PaymentSource | null,
  userId: string,
): Promise<PlanAllocation> => {
  const draft = withSource(save.draft, source);
  if (save.isNew) {
    const saved = await dataService.createAllocations(
      [{ ...draft, id: save.id }],
      userId,
    );

    return saved[0];
  } else {
    return dataService.updateAllocation(draft, save.id, userId);
  }
};

const withSource = (
  draft: AllocationDraft,
  source: PaymentSource | null,
): AllocationDraft => {
  if (null === source) {
    return draft;
  } else {
    return { ...draft, payment_source_id: source.id };
  }
};

const writeLinks = async (
  save: AllocationSave,
  userId: string,
): Promise<void> => {
  await Promise.all([
    dataService.linkToAllocation(
      'categories',
      save.categoryIds,
      save.id,
      userId,
    ),
    dataService.linkToAllocation(
      'categories',
      save.removedCategoryIds,
      null,
      userId,
    ),
    dataService.linkToAllocation(
      'recurring_expenses',
      save.billIds,
      save.id,
      userId,
    ),
    dataService.linkToAllocation(
      'recurring_expenses',
      save.removedBillIds,
      null,
      userId,
    ),
  ]);
};

const relink = <T extends { id: string; allocation_id?: string | null }>(
  rows: T[],
  allocationId: string,
  linkedIds: string[],
  removedIds: string[],
): T[] =>
  rows.map((row) => {
    if (linkedIds.includes(row.id)) {
      return { ...row, allocation_id: allocationId };
    } else if (removedIds.includes(row.id)) {
      return { ...row, allocation_id: null };
    } else {
      return row;
    }
  });
