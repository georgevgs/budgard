import { useEffect, useState } from 'react';
import { useAuth } from '@/common/contexts/AuthContext';
import { transactionRuleService } from '@/common/api/transactionRuleService';
import { removeOptimistic } from '@/common/hooks/dataOps/helpers';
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
          setState({ ownerId: userId, status: 'ready', rules });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ ownerId: userId, status: 'error', rules: [] });
        }
      });

    return () => controller.abort();
  }, [userId, revision]);

  const updateRules = (update: RulesUpdate) => {
    setState((current) => {
      if (current.ownerId === userId) {
        return { ...current, rules: resolveRules(update, current.rules) };
      } else {
        return current;
      }
    });
  };

  const removeRule = (ruleId: string): (() => void) =>
    removeOptimistic(updateRules, ruleId);

  const retry = () => {
    setState(initialState(userId));
    setRevision((current) => current + 1);
  };

  return { ...state, removeRule, retry };
};

type RulesUpdate =
  TransactionRule[] | ((current: TransactionRule[]) => TransactionRule[]);

type RulesState = {
  ownerId: string;
  status: 'loading' | 'ready' | 'error';
  rules: TransactionRule[];
};

const initialState = (ownerId: string): RulesState => ({
  ownerId,
  status: 'loading',
  rules: [],
});

const resolveRules = (update: RulesUpdate, rules: TransactionRule[]) => {
  if ('function' === typeof update) {
    return update(rules);
  } else {
    return update;
  }
};
