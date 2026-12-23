import {
  withoutRetiredFields,
  type ExpenseWritePayload,
} from '@/common/api/dataAccess';
import { patchById } from '@/common/hooks/dataOps/helpers';
import type { ToastParams } from '@/common/hooks/useToast';
import { haptics } from '@/constants/haptics';
import { createClientId, offlineQueue } from '@/constants/offlineQueue';
import type { TranslateFunction } from '@/constants/translate';
import type { Expense } from '@/types/Expense';

export type OfflineEntity = 'expense' | 'income';

export type OfflineSave = {
  entity: OfflineEntity;
  fields: ExpenseWritePayload;
  editedId: string | undefined;
  ownerId: string;
};

type OfflineFeedback = {
  toast: (params: ToastParams) => void;
  t: TranslateFunction;
};

const SAVE_TYPES = {
  expense: { create: 'createExpense', update: 'updateExpense' },
  income: { create: 'createIncome', update: 'updateIncome' },
} as const;

const DELETE_TYPES = {
  expense: 'deleteExpense',
  income: 'deleteIncome',
} as const;

const isEditedId = (id: string | undefined): id is string => {
  return undefined !== id && '' !== id;
};

export const withClientId = <Fields extends { id?: string }>(
  fields: Fields,
  editedId: string | undefined,
): Fields => {
  if (isEditedId(editedId)) {
    return fields;
  } else {
    return { ...fields, id: createClientId() };
  }
};

export const queueSaveOffline = async (save: OfflineSave): Promise<void> => {
  const { entity, fields, editedId, ownerId } = save;
  if (isEditedId(editedId)) {
    await offlineQueue.enqueueWithReconcile(SAVE_TYPES[entity].update, {
      ...fields,
      user_id: ownerId,
      id: editedId,
    });
  } else {
    await offlineQueue.enqueueWithReconcile(SAVE_TYPES[entity].create, {
      ...fields,
      user_id: ownerId,
      __tempId: fields.id,
    });
  }
};

export const applyOfflineSave = (
  rows: Expense[],
  save: OfflineSave,
): Expense[] => {
  const localRow = {
    ...withoutRetiredFields(save.fields),
    user_id: save.ownerId,
  };
  if (isEditedId(save.editedId)) {
    return patchById(rows, save.editedId, localRow);
  } else {
    const created = {
      ...localRow,
      created_at: new Date().toISOString(),
    } as Expense;

    return [created, ...rows];
  }
};

export const queueDeleteOffline = (
  entity: OfflineEntity,
  rowId: string,
): Promise<void> => {
  return offlineQueue.enqueueWithReconcile(DELETE_TYPES[entity], {
    id: rowId,
  });
};

export const announceOfflineSave = (
  feedback: OfflineFeedback,
  description: string,
): void => {
  haptics.success();
  feedback.toast({
    variant: 'success',
    title: feedback.t('offline.savedOffline'),
    description,
  });
};

export const announceOfflineDelete = (feedback: OfflineFeedback): void => {
  haptics.success();
  feedback.toast({
    variant: 'success',
    title: feedback.t('offline.deleteSavedOffline'),
    description: feedback.t('offline.willSync'),
  });
};
