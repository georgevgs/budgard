import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTransactionRules } from '@/pages/settings/hooks/useTransactionRules';
import type { TransactionRule } from '@/types/TransactionRule';

const service = vi.hoisted(() => ({ getRules: vi.fn() }));
const auth = vi.hoisted(() => ({ userId: 'owner-1' }));

vi.mock('@/common/api/transactionRuleService', () => ({
  transactionRuleService: service,
}));
vi.mock('@/common/contexts/AuthContext', () => ({
  useAuth: () => auth,
}));

const buildRule = (id: string): TransactionRule => ({
  id,
  user_id: 'owner-1',
  match_type: 'contains',
  match_value: id,
  transaction_type: 'expense',
  rename_to: id,
  category_id: null,
  tag_id: null,
  priority: 0,
  is_active: true,
  created_at: '2026-10-01',
  updated_at: '2026-10-01',
});

const rules = [buildRule('rule-1'), buildRule('rule-2'), buildRule('rule-3')];

beforeEach(() => {
  vi.resetAllMocks();
  auth.userId = 'owner-1';
  service.getRules.mockResolvedValue(rules);
});

describe('useTransactionRules', () => {
  it('goes from loading to ready with the rules', async () => {
    const { result } = renderHook(() => useTransactionRules());

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.rules).toEqual(rules);
  });

  it('reports an error with no rules when the fetch rejects', async () => {
    service.getRules.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useTransactionRules());

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.rules).toEqual([]);
  });

  it('retry goes back to loading and fetches again', async () => {
    service.getRules.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useTransactionRules());
    await waitFor(() => expect(result.current.status).toBe('error'));

    act(() => result.current.retry());

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(service.getRules).toHaveBeenCalledTimes(2);
    expect(result.current.rules).toEqual(rules);
  });

  it('removes a rule and the undo restores it at its old index', async () => {
    const { result } = renderHook(() => useTransactionRules());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    const removal = { undo: () => {} };
    act(() => {
      removal.undo = result.current.removeRule('rule-2');
    });
    expect(result.current.rules.map((rule) => rule.id)).toEqual([
      'rule-1',
      'rule-3',
    ]);

    act(() => removal.undo());
    expect(result.current.rules.map((rule) => rule.id)).toEqual([
      'rule-1',
      'rule-2',
      'rule-3',
    ]);
  });

  it('ignores an undo created for a previous owner', async () => {
    const { result, rerender } = renderHook(() => useTransactionRules());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const removal = { undo: () => {} };
    act(() => {
      removal.undo = result.current.removeRule('rule-1');
    });

    const nextRules = [buildRule('next-1')];
    service.getRules.mockResolvedValue(nextRules);
    auth.userId = 'owner-2';
    rerender();
    await waitFor(() => expect(result.current.rules).toEqual(nextRules));

    act(() => removal.undo());
    expect(result.current.rules).toEqual(nextRules);
  });
});
