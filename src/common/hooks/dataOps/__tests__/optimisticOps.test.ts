// Shared-mock suite for the dataOps hooks that were folded onto
// useMutationRunner. One mock setup, several hooks — they all depend on the
// same four modules.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { Tag } from '@/types/Tag';

const mockToast = vi.fn();
vi.mock('@/common/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

vi.mock('@/common/contexts/FinancialSpaceContext', () => ({
  useFinancialSpace: () => ({ activeOwnerId: 'u1' }),
}));

const mockShowErrorToast = vi.fn();
vi.mock('@/common/hooks/dataOps/useShowErrorToast', () => ({
  useShowErrorToast: () => mockShowErrorToast,
}));

const mockHaptics = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  selection: vi.fn(),
}));
vi.mock('@/constants/haptics', () => ({ haptics: mockHaptics }));

const mockSentry = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock('@/config/sentry', () => mockSentry);

const svc = vi.hoisted(() => ({
  createTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  createTag: vi.fn(),
  updateTag: vi.fn(),
  deleteTag: vi.fn(),
}));
vi.mock('@/common/api/dataService', () => ({ dataService: svc }));

// Stateful setters. Rollback captures the previous list *inside* an updater,
// so a setter that never invokes updaters would fake every rollback.
const store = vi.hoisted(() => ({
  templates: [] as unknown[],
  tags: [] as unknown[],
  expenses: [] as unknown[],
}));

const mockRefreshExpenses = vi.hoisted(() => vi.fn());

const setterFor = (key: keyof typeof store) => (arg: unknown) => {
  if (typeof arg === 'function') {
    store[key] = (arg as (p: unknown[]) => unknown[])(store[key]);

    return;
  }
  store[key] = arg as unknown[];
};

vi.mock('@/common/contexts/DataContext', () => ({
  useDataConfig: () => ({ isInitialized: true }),
  useDataActions: () => ({
    setTemplates: setterFor('templates'),
    setTags: setterFor('tags'),
    setExpenses: setterFor('expenses'),
    refreshExpenses: mockRefreshExpenses,
  }),
}));

import { useTemplateOps } from '@/common/hooks/dataOps/useTemplateOps';
import { useTagOps } from '@/common/hooks/dataOps/useTagOps';

beforeEach(() => {
  vi.clearAllMocks();
  store.templates = [];
  store.tags = [];
  store.expenses = [];
});

// --- Templates ---

describe('useTemplateOps', () => {
  it('shows the template immediately then swaps in the saved row', async () => {
    svc.createTemplate.mockResolvedValue({ id: 'srv' });

    const ops = renderHook(() => useTemplateOps()).result;
    await act(async () => {
      await ops.current.handleTemplateCreate({ description: 'Coffee' });
    });

    expect(store.templates).toEqual([{ id: 'srv' }]);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'success' }),
    );
  });

  it('drops the optimistic template when the save fails', async () => {
    svc.createTemplate.mockRejectedValue(new Error('down'));

    const ops = renderHook(() => useTemplateOps()).result;
    await act(async () => {
      await expect(
        ops.current.handleTemplateCreate({ description: 'Coffee' }),
      ).rejects.toThrow();
    });

    expect(store.templates).toEqual([]);
  });

  it('restores the template when the delete fails', async () => {
    const before = [{ id: 't1' }];
    store.templates = [...before];
    svc.deleteTemplate.mockRejectedValue(new Error('down'));

    const ops = renderHook(() => useTemplateOps()).result;
    await act(async () => {
      await expect(ops.current.handleTemplateDelete('t1')).rejects.toThrow();
    });

    expect(store.templates).toEqual(before);
  });
});

// --- Tags ---

describe('useTagOps', () => {
  it('keeps the tag list sorted by name and returns the saved tag', async () => {
    store.tags = [
      { id: 'a', name: 'Apple' },
      { id: 'z', name: 'Zebra' },
    ];
    svc.createTag.mockResolvedValue({ id: 'srv', name: 'Mango' } as Tag);

    const ops = renderHook(() => useTagOps()).result;
    let returned: Tag | undefined;
    await act(async () => {
      returned = await ops.current.handleTagCreate('Mango', '#fff');
    });

    expect((store.tags as Tag[]).map((t) => t.name)).toEqual([
      'Apple',
      'Mango',
      'Zebra',
    ]);
    expect(returned?.id).toBe('srv');
  });

  it('removes the optimistic tag when the create fails', async () => {
    svc.createTag.mockRejectedValue(new Error('down'));

    const ops = renderHook(() => useTagOps()).result;
    await act(async () => {
      await expect(
        ops.current.handleTagCreate('Mango', '#fff'),
      ).rejects.toThrow();
    });

    expect(store.tags).toEqual([]);
  });

  it('renames the tag across expense rows too', async () => {
    store.tags = [{ id: 't1', name: 'Old' }];
    store.expenses = [
      { id: 'e1', tag_id: 't1', tag: { id: 't1', name: 'Old' } },
    ];
    svc.updateTag.mockResolvedValue(undefined);

    const ops = renderHook(() => useTagOps()).result;
    await act(async () => {
      await ops.current.handleTagUpdate('t1', 'New');
    });

    expect((store.tags as Tag[])[0].name).toBe('New');
    expect((store.expenses as { tag: Tag }[])[0].tag.name).toBe('New');
  });

  it('resyncs expenses from the server when a tag write rolls back', async () => {
    // The embedded rows cannot be un-swept by hand, so a failed tag write
    // restores the tag list and refetches the expenses.
    const beforeTags = [{ id: 't1', name: 'Old' }];
    store.tags = [...beforeTags];
    store.expenses = [
      { id: 'e1', tag_id: 't1', tag: { id: 't1', name: 'Old' } },
    ];
    svc.updateTag.mockRejectedValue(new Error('down'));

    const ops = renderHook(() => useTagOps()).result;
    await act(async () => {
      await expect(ops.current.handleTagUpdate('t1', 'New')).rejects.toThrow();
    });

    expect(store.tags).toEqual(beforeTags);
    expect(mockRefreshExpenses).toHaveBeenCalled();
  });

  it('clears the tag off expenses when it is deleted', async () => {
    store.tags = [{ id: 't1', name: 'Gone' }];
    store.expenses = [
      { id: 'e1', tag_id: 't1', tag: { id: 't1', name: 'Gone' } },
    ];
    svc.deleteTag.mockResolvedValue(undefined);

    const ops = renderHook(() => useTagOps()).result;
    await act(async () => {
      await ops.current.handleTagDelete('t1');
    });

    expect(store.tags).toEqual([]);
    const expense = (store.expenses as { tag_id?: string; tag?: Tag }[])[0];
    expect(expense.tag_id).toBeUndefined();
    expect(expense.tag).toBeUndefined();
  });
});
