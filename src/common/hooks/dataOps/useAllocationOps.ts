import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { dataService } from '@/common/api/dataService';
import { useAuth } from '@/common/contexts/AuthContext';
import { useDataActions } from '@/common/contexts/DataContext';
import {
  createLinkChange,
  patchById,
  updateBooksOrNull,
} from '@/common/hooks/dataOps/helpers';
import { useMutationRunner } from '@/common/hooks/dataOps/useMutationRunner';
import type {
  AllocationDraft,
  NewPaymentSource,
  PaymentSource,
  PlanAllocation,
  PlanBooks,
} from '@/types/BudgetPlan';

export type AllocationSave = {
  id: string;
  isNew: boolean;
  draft: AllocationDraft;
  // A source typed into the form that does not exist yet. Its id is chosen
  // on the device, so a retry lands on the same row.
  newSource: NewPaymentSource | null;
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
        optimistic: () => {
          const shown = createShownAllocation(save, userId);
          const { categories, bills } = createSaveLinks(save);
          setPlanBooks(shown.apply);
          setCategories(categories.apply);
          setRecurringExpenses(bills.apply);

          return () => {
            setPlanBooks(shown.undo);
            setCategories(categories.undo);
            setRecurringExpenses(bills.undo);
          };
        },
        perform: async () => {
          const source = await createSourceOrNull(save.newSource, userId);
          const allocation = await writeAllocation(save, userId);
          await writeLinks(save, userId);

          return { source, allocation };
        },
        // A refetch that was already on its way may have put the old rows
        // back, so the saved ones are laid over whatever is there.
        commit: ({ source, allocation }) => {
          setPlanBooks((books) =>
            updateBooksOrNull(books, (current) =>
              withAllocation(current, source, allocation),
            ),
          );
          const { categories, bills } = createSaveLinks(save);
          setCategories(categories.apply);
          setRecurringExpenses(bills.apply);
        },
      });

    const handleAllocationArchive = (allocation: PlanAllocation) => {
      const setArchived = (isArchived: boolean) =>
        setPlanBooks((books) =>
          updateBooksOrNull(books, (current) => ({
            ...current,
            allocations: patchById(current.allocations, allocation.id, {
              is_archived: isArchived,
            }),
          })),
        );

      return runMutation({
        operation: 'archiveAllocation',
        errorMessage: t('fullPlan.toasts.saveFailed'),
        optimistic: () => {
          setArchived(true);

          return () => setArchived(false);
        },
        perform: () =>
          dataService.updateAllocation(
            { is_archived: true },
            allocation.id,
            userId,
          ),
        commit: () => setArchived(true),
      });
    };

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

const withAllocation = (
  books: PlanBooks,
  source: PaymentSource | null,
  allocation: PlanAllocation,
): PlanBooks => ({
  ...books,
  sources: withSource(books.sources, source),
  allocations: [
    ...books.allocations.filter((item) => item.id !== allocation.id),
    allocation,
  ].sort((left, right) => left.position - right.position),
});

const withSource = (
  sources: PaymentSource[],
  source: PaymentSource | null,
): PaymentSource[] => {
  if (null === source) {
    return sources;
  } else {
    return [...sources.filter((item) => item.id !== source.id), source];
  }
};

const createSaveLinks = (save: AllocationSave) => ({
  categories: createLinkChange([
    { allocationId: save.id, ids: save.categoryIds },
    { allocationId: null, ids: save.removedCategoryIds },
  ]),
  bills: createLinkChange([
    { allocationId: save.id, ids: save.billIds },
    { allocationId: null, ids: save.removedBillIds },
  ]),
});

// The allocation before it is saved, as two updaters. The undo leaves the row
// alone once something newer has replaced it, a second edit or a refetch.
const createShownAllocation = (save: AllocationSave, userId: string) => {
  const created = { user_id: userId, created_at: new Date().toISOString() };
  const shown = { ...save.draft, ...created, id: save.id };
  const source = shownSourceOrNull(save.newSource, created);
  const previous = new Map<string, PlanAllocation>();

  return {
    apply: (books: PlanBooks | null) =>
      updateBooksOrNull(books, (current) => {
        current.allocations
          .filter((item) => save.id === item.id)
          .forEach((item) => previous.set(item.id, item));

        return withAllocation(current, source, shown);
      }),
    undo: (books: PlanBooks | null) =>
      updateBooksOrNull(books, (current) => ({
        ...current,
        sources: current.sources.filter((item) => item !== source),
        allocations: current.allocations
          .map((item) => {
            if (item === shown) {
              return previous.get(item.id) ?? item;
            } else {
              return item;
            }
          })
          .filter((item) => item !== shown),
      })),
  };
};

const shownSourceOrNull = (
  source: NewPaymentSource | null,
  created: Pick<PaymentSource, 'user_id' | 'created_at'>,
): PaymentSource | null => {
  if (null === source) {
    return null;
  } else {
    return { ...source, ...created };
  }
};

const createSourceOrNull = (
  source: NewPaymentSource | null,
  userId: string,
): Promise<PaymentSource | null> => {
  if (null === source) {
    return Promise.resolve(null);
  } else {
    return dataService.createPaymentSource(source, userId);
  }
};

const writeAllocation = async (
  save: AllocationSave,
  userId: string,
): Promise<PlanAllocation> => {
  if (save.isNew) {
    const saved = await dataService.createAllocations(
      [{ ...save.draft, id: save.id }],
      userId,
    );

    return saved[0];
  } else {
    return dataService.updateAllocation(save.draft, save.id, userId);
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
