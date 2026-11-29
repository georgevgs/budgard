import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/common/contexts/AuthContext';
import { transactionRuleService } from '@/common/api/transactionRuleService';
import type { TransactionRule } from '@/types/TransactionRule';

export const useTransactionRules = () => {
  const { userId } = useAuth();
  const [state, setState] = useState(() => initialState(userId));
  const [revision, setRevision] = useState(0);
  if (state.ownerId !== userId) {
    setState(initialState(userId));
  }

  useEffect(() => {
    const controller = new AbortController();
    void transactionRuleService
      .getRules(userId, controller.signal)
      .then((rules) => {
        if (!controller.signal.aborted) {
          setState({
            ownerId: userId,
            rules,
            isLoading: false,
            hasError: false,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({
            ownerId: userId,
            rules: [],
            isLoading: false,
            hasError: true,
          });
        }
      });

    return () => controller.abort();
  }, [userId, revision]);

  const setRules = useCallback(
    (
      update:
        TransactionRule[] | ((current: TransactionRule[]) => TransactionRule[]),
    ) => {
      setState((current) => {
        if (current.ownerId !== userId) {
          return current;
        }
        let rules: TransactionRule[];
        if (typeof update === 'function') {
          rules = update(current.rules);
        } else {
          rules = update;
        }

        return { ...current, rules };
      });
    },
    [userId],
  );

  const retry = () => {
    setState(initialState(userId));
    setRevision((current) => current + 1);
  };

  return { ...state, setRules, retry };
};

type RulesState = {
  ownerId: string;
  rules: TransactionRule[];
  isLoading: boolean;
  hasError: boolean;
};

const initialState = (ownerId: string): RulesState => ({
  ownerId,
  rules: [],
  isLoading: true,
  hasError: false,
});
