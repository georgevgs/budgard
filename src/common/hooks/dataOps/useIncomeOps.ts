import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/common/hooks/useToast';
import { useDataActions, useDataConfig } from '@/common/contexts/DataContext';
import { dataService } from '@/common/api/dataService';
import { haptics } from '@/constants/haptics';
import { isOfflineError } from '@/constants/offlineError';
import type { Expense } from '@/types/Expense';
import {
  replaceById,
  pickByEdit,
  reconcileImportedRows,
} from '@/common/hooks/dataOps/helpers';
import {
  announceOfflineDelete,
  announceOfflineSave,
  applyOfflineSave,
  keepDeleteOnDevice,
  keepSaveOnDevice,
  queueDeleteOffline,
  queueSaveOffline,
  withClientId,
  type OfflineSave,
} from '@/common/hooks/dataOps/offlineWrites';
import { mergeUniqueById } from '@/common/contexts/dataContextHelpers';
import { useMutationRunner } from '@/common/hooks/dataOps/useMutationRunner';
import { useAuth } from '@/common/contexts/AuthContext';

type BulkIncomeRow = {
  date: string;
  description: string;
  amount: number;
  category_id: string | null;
};

export const useIncomeOps = () => {
  const { userId } = useAuth();
  const { isInitialized } = useDataConfig();
  const { setIncomes, refreshIncomes } = useDataActions();
  const { toast } = useToast();
  const { t } = useTranslation();
  const runMutation = useMutationRunner();

  return useMemo(() => {
    const shouldSkip = !isInitialized;

    // Queues the write and applies it locally, so the row looks saved while
    // the device is offline. Returns true to tell the runner it is handled.
    const saveIncomeOffline = async (
      error: unknown,
      incomeData: Partial<Expense>,
      incomeId: string | undefined,
    ): Promise<boolean> => {
      if (isOfflineError(error)) {
        const save: OfflineSave = {
          entity: 'income',
          fields: incomeData,
          editedId: incomeId,
          ownerId: userId,
        };
        await queueSaveOffline(save);
        setIncomes((previous) => applyOfflineSave(previous, save));
        announceOfflineSave({ toast, t }, t('offline.willSync'));

        return true;
      } else {
        return false;
      }
    };

    const deleteIncomeOffline = async (
      error: unknown,
      incomeId: string,
    ): Promise<boolean> => {
      if (isOfflineError(error)) {
        await queueDeleteOffline('income', incomeId);
        setIncomes((previous) =>
          previous.filter((income) => income.id !== incomeId),
        );
        announceOfflineDelete({ toast, t });

        return true;
      } else {
        return false;
      }
    };

    // Server-first: an income row carries server-derived columns, so it is
    // shown only once the write lands (or once it is safely queued).
    const handleIncomeSubmit = async (
      incomeData: Partial<Expense>,
      incomeId?: string,
    ): Promise<Expense | null> => {
      // Chosen once per submit, so a retry, an offline replay or a request
      // that outlived its timeout all name the same row — see withClientId.
      const writeData = withClientId(incomeData, incomeId);
      const save: OfflineSave = {
        entity: 'income',
        fields: writeData,
        editedId: incomeId,
        ownerId: userId,
      };
      const saved = await runMutation<Expense>({
        operation: pickByEdit(incomeId, 'updateIncome', 'createIncome'),
        shouldSkip,
        errorMessage: pickByEdit(
          incomeId,
          t('income.toasts.updateFailed'),
          t('income.toasts.addFailed'),
        ),
        keepOnDevice: (send) => keepSaveOnDevice(save, send),
        successMessage: pickByEdit(
          incomeId,
          t('income.toasts.updated'),
          t('income.toasts.added'),
        ),
        offlineFallback: (error) =>
          saveIncomeOffline(error, writeData, incomeId),
        perform: () => {
          if (incomeId) {
            return dataService.updateIncome(writeData, incomeId);
          }

          return dataService.createIncome(writeData, userId);
        },
        commit: (row) =>
          setIncomes((prev) => {
            if (incomeId) {
              return replaceById(prev, incomeId, row);
            }

            return [row, ...prev];
          }),
      });

      return saved ?? null;
    };

    // The row is removed once the delete lands, not before — a failed delete
    // that already emptied the row would read as data loss.
    const handleIncomeDelete = (incomeId: string) =>
      runMutation({
        operation: 'deleteIncome',
        shouldSkip,
        errorMessage: t('income.toasts.deleteFailed'),
        keepOnDevice: (send) => keepDeleteOnDevice('income', incomeId, send),
        onStart: () => haptics.warning(),
        successHaptic: 'none',
        offlineFallback: (error) => deleteIncomeOffline(error, incomeId),
        perform: () => dataService.deleteIncome(incomeId),
        commit: () =>
          setIncomes((prev) => prev.filter((e) => e.id !== incomeId)),
      });

    // The insert returns the created rows with their embeds, so merging them
    // into state replaces a full-history re-download.
    const handleBulkIncomeImport = async (incomesData: BulkIncomeRow[]) => {
      await runMutation({
        operation: 'importIncomes',
        shouldSkip,
        errorMessage: t('import.importError'),
        // The import flow owns retries because one half may already be saved.
        isRetryable: false,
        perform: async () => {
          const created = await dataService.createIncomesBulk(
            incomesData,
            userId,
          );
          setIncomes((prev) => mergeUniqueById(prev, created));
          await reconcileImportedRows(userId, created, refreshIncomes);
        },
      });
    };

    return { handleIncomeSubmit, handleIncomeDelete, handleBulkIncomeImport };
  }, [
    userId,
    isInitialized,
    setIncomes,
    refreshIncomes,
    runMutation,
    toast,
    t,
  ]);
};
