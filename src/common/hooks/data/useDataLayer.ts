import { useState, useEffect, useMemo, useReducer, useRef } from 'react';
import { useAuth } from '@/common/contexts/AuthContext';
import {
  dataReducer,
  EMPTY_DATA,
  createSetters,
} from '@/common/hooks/data/dataReducer';
import { useDataLifecycle } from '@/common/hooks/data/useDataLifecycle';
import {
  createLocalWriteLog,
  trackWrites,
} from '@/common/hooks/data/localWrites';
import { useDataSnapshot } from '@/common/hooks/data/useDataSnapshot';
import { useDataSlices } from '@/common/hooks/data/useDataSlices';
import type { DataActions } from '@/common/contexts/DataContext.types';
import { loadDataSnapshot } from '@/constants/dataCache';

export const useDataLayer = () => {
  const { userId, isLoading: isAuthLoading } = useAuth();
  const [data, dispatch] = useReducer(dataReducer, EMPTY_DATA);
  const [bootedUserId, setBootedUserId] = useState('');
  const setters = useMemo(() => createSetters(dispatch), []);
  const [writeLog] = useState(() => createLocalWriteLog());
  const expensesRef = useRef(data.expenses);
  const refreshers = useDataLifecycle(
    userId,
    isAuthLoading,
    setters,
    dispatch,
    writeLog,
  );
  useDataSnapshot(data, userId);
  const slices = useDataSlices(data);

  useEffect(() => {
    // Only committed values reach optimistic mutation callbacks.
    expensesRef.current = data.expenses;
  }, [data.expenses]);

  // Adjust during render so a new identity never paints the previous user's
  // data. Fetches and cache deletion belong to the lifecycle effect.
  if (false === isAuthLoading && userId !== bootedUserId) {
    setBootedUserId(userId);
    dispatch({ type: 'reset' });
    if ('' !== userId) {
      const snapshot = loadDataSnapshot(userId);
      if (null !== snapshot) {
        dispatch({ type: 'hydrate', snapshot });
      }
    }
  }

  const actions = useMemo<DataActions>(
    () => ({
      ...refreshers,
      ...setters,
      setExpenses: (value) => setters.setExpenses(trackWrites(writeLog, value)),
      setIncomes: (value) => setters.setIncomes(trackWrites(writeLog, value)),
      expensesRef,
    }),
    [refreshers, setters, writeLog],
  );

  return {
    actions,
    ...slices,
    expenses: data.expenses,
    incomes: data.incomes,
    tags: data.tags,
    templates: data.templates,
    categoryBudgets: data.categoryBudgets,
    planBooks: data.planBooks,
  };
};
