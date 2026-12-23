import { describe, it, expect, vi, beforeEach } from 'vitest';

const linkImported = vi.hoisted(() => vi.fn());
vi.mock('@/common/api/recurringSuggestionService', () => ({
  recurringSuggestionService: { linkImported },
}));
const captureException = vi.hoisted(() => vi.fn());
vi.mock('@/config/sentry', () => ({ captureException }));

import { reconcileImportedRows } from '@/common/hooks/dataOps/helpers';
import type { Expense } from '@/types/Expense';

const importedRow = (id: string): Expense => ({
  id,
  user_id: 'owner',
  amount: 12,
  description: 'Statement row',
  date: '2026-12-01',
  created_at: '2026-12-01T10:00:00Z',
});

const IMPORTED = [importedRow('row-1'), importedRow('row-2')];

describe('reconcileImportedRows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('links the rows it just inserted and refreshes', async () => {
    linkImported.mockResolvedValue(2);
    const refresh = vi.fn().mockResolvedValue(undefined);

    await reconcileImportedRows('owner', IMPORTED, refresh);

    expect(linkImported).toHaveBeenCalledWith('owner', ['row-1', 'row-2']);
    expect(refresh).toHaveBeenCalled();
  });

  it('skips the refresh when nothing was linked', async () => {
    linkImported.mockResolvedValue(0);
    const refresh = vi.fn();

    await reconcileImportedRows('owner', IMPORTED, refresh);

    expect(refresh).not.toHaveBeenCalled();
  });

  // It runs after the rows are saved. Letting its failure through reported a
  // saved import as failed, and the user's retry inserted every row again.
  it('does not fail an import whose rows are already saved', async () => {
    linkImported.mockRejectedValue(new Error('rpc down'));
    const refresh = vi.fn();

    await expect(
      reconcileImportedRows('owner', IMPORTED, refresh),
    ).resolves.toBe(undefined);
    expect(refresh).not.toHaveBeenCalled();
    expect(captureException).toHaveBeenCalled();
  });
});
