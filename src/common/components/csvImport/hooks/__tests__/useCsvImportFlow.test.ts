import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const mockToast = vi.hoisted(() => vi.fn());
vi.mock('@/common/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

const data = vi.hoisted(() => ({ categories: [] as unknown[] }));
vi.mock('@/common/contexts/DataContext', () => ({
  useCategoriesData: () => ({ expenseCategories: data.categories }),
}));

const expenseOps = vi.hoisted(() => ({ handleBulkExpenseImport: vi.fn() }));
vi.mock('@/common/hooks/dataOps/useExpenseOps', () => ({
  useExpenseOps: () => expenseOps,
}));

const incomeOps = vi.hoisted(() => ({ handleBulkIncomeImport: vi.fn() }));
vi.mock('@/common/hooks/dataOps/useIncomeOps', () => ({
  useIncomeOps: () => incomeOps,
}));

import { useCsvImportFlow } from '@/common/components/csvImport/hooks/useCsvImportFlow';

// --- Fixtures ---

const CSV = [
  'Date,Description,Category,Amount',
  '2026-08-01,Coffee,Food,3.50',
  '2026-08-02,Tea,Unknown Cat,2.00',
].join('\n');

// `L` is QIF's category field — without it the file carries no taxonomy to
// reconcile and the unmatched-category assertions below would be vacuous.
const QIF = [
  '!Type:Bank',
  'D08/01/2026',
  'T-12.34',
  'PSupermarket',
  'LGroceries',
  '^',
].join('\n');

// Drives the flow the way the component does: through a file input event.
const dropFile = async (
  result: ReturnType<typeof render>,
  name: string,
  content: string,
) => {
  const file = new File([content], name, { type: 'text/plain' });
  await act(async () => {
    result.current.handleFileInput({
      target: { files: [file] },
    } as never);
  });
};

const onClose = vi.fn();
const render = () => renderHook(() => useCsvImportFlow(onClose)).result;

beforeEach(() => {
  vi.clearAllMocks();
  data.categories = [
    { id: 'c1', name: 'Food', type: 'expense' },
    { id: 'c2', name: 'Transport', type: 'expense' },
  ];
  expenseOps.handleBulkExpenseImport.mockResolvedValue(undefined);
  incomeOps.handleBulkIncomeImport.mockResolvedValue(undefined);
});

describe('accepting a file', () => {
  it('starts on the upload step', () => {
    expect(render().current.step).toBe('upload');
  });

  it('rejects a file type it cannot read', async () => {
    const r = render();

    await dropFile(r, 'photo.png', 'not a csv');

    expect(r.current.step).toBe('upload');
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'destructive' }),
    );
  });

  it('refuses a file over the size limit without reading it', async () => {
    const flow = render();
    const file = new File([CSV], 'statement.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'size', { value: 10485761 });
    const readAsText = vi.spyOn(FileReader.prototype, 'readAsText');

    await act(async () => {
      flow.current.handleFileInput({ target: { files: [file] } } as never);
    });

    expect(flow.current.step).toBe('upload');
    expect(readAsText).not.toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'import.fileTooLarge',
        variant: 'destructive',
      }),
    );
    readAsText.mockRestore();
  });

  it('sends a CSV to the mapping step with a suggested mapping', async () => {
    const r = render();

    await dropFile(r, 'statement.csv', CSV);

    await waitFor(() => expect(r.current.step).toBe('mapping'));
    expect(r.current.csvPreview).not.toBeNull();
    // Headers are recognised rather than left at the defaults.
    expect(r.current.columnMapping.dateColumn).toBe(0);
    expect(r.current.columnMapping.descriptionColumn).toBe(1);
    expect(r.current.columnMapping.categoryColumn).toBe(2);
    expect(r.current.columnMapping.amountColumn).toBe(3);
  });

  it('skips mapping for a statement that describes its own fields', async () => {
    // OFX and QIF carry named fields, so there is nothing to map.
    const r = render();

    await dropFile(r, 'export.qif', QIF);

    await waitFor(() => expect(r.current.step).toBe('preview'));
    expect(r.current.validRows.length).toBeGreaterThan(0);
  });

  it('offers a statement own category names for mapping', async () => {
    // "Groceries" is the exporting app's taxonomy, not the user's (Food /
    // Transport), so it is surfaced for mapping rather than silently dropped.
    const r = render();

    await dropFile(r, 'export.qif', QIF);

    await waitFor(() => expect(r.current.step).toBe('preview'));
    expect(r.current.unmatchedCategories).toEqual(['Groceries']);
    expect(r.current.categoryMappings.get('Groceries')).toBeNull();
  });

  it('does not offer a statement category the user already has', async () => {
    const r = render();
    const matching = QIF.replace('LGroceries', 'LFood');

    await dropFile(r, 'export.qif', matching);

    await waitFor(() => expect(r.current.step).toBe('preview'));
    expect(r.current.unmatchedCategories).toEqual([]);
  });
});

describe('mapping to preview', () => {
  it('surfaces categories it could not match', async () => {
    const r = render();
    await dropFile(r, 'statement.csv', CSV);
    await waitFor(() => expect(r.current.step).toBe('mapping'));

    act(() => r.current.handleProceedToPreview());

    expect(r.current.step).toBe('preview');
    expect(r.current.unmatchedCategories).toContain('Unknown Cat');
    // Unmatched categories start as "skip" until the user picks one.
    expect(r.current.categoryMappings.get('Unknown Cat')).toBeNull();
  });

  it('lets the user assign an unmatched category', async () => {
    const r = render();
    await dropFile(r, 'statement.csv', CSV);
    await waitFor(() => expect(r.current.step).toBe('mapping'));
    act(() => r.current.handleProceedToPreview());

    act(() => r.current.handleCategoryMapping('Unknown Cat', 'c2'));

    expect(r.current.categoryMappings.get('Unknown Cat')).toBe('c2');
  });

  it('updates one mapped column without disturbing the others', async () => {
    const r = render();
    await dropFile(r, 'statement.csv', CSV);
    await waitFor(() => expect(r.current.step).toBe('mapping'));

    act(() => r.current.updateColumnMapping('amountColumn', 2));

    expect(r.current.columnMapping.amountColumn).toBe(2);
    expect(r.current.columnMapping.dateColumn).toBe(0);
  });
});

describe('importing', () => {
  const reachPreview = async () => {
    const r = render();
    await dropFile(r, 'statement.csv', CSV);
    await waitFor(() => expect(r.current.step).toBe('mapping'));
    act(() => r.current.handleProceedToPreview());

    return r;
  };

  it('includes income by default for Budgard exports and sends refunds to expense import', async () => {
    const flow = render();
    const csv = [
      'Date,Type,Amount,Category,Description,Tags',
      '2026-08-01,Income,100.00,,Paycheck,',
      '2026-08-02,Expense,10.00,Food,Refund,',
    ].join('\n');
    await dropFile(flow, 'budgard.csv', csv);
    await waitFor(() => expect(flow.current.step).toBe('mapping'));

    expect(flow.current.shouldSkipIncome).toBe(false);
    act(() => flow.current.handleProceedToPreview());
    await act(async () => {
      await flow.current.handleImport();
    });

    expect(expenseOps.handleBulkExpenseImport).toHaveBeenCalledWith([
      {
        date: '2026-08-02',
        description: 'Refund',
        amount: -10,
        category_id: 'c1',
      },
    ]);
    expect(incomeOps.handleBulkIncomeImport).toHaveBeenCalledWith([
      {
        date: '2026-08-01',
        description: 'Paycheck',
        amount: 100,
        category_id: null,
      },
    ]);
  });

  it('writes the rows and closes on success', async () => {
    const r = await reachPreview();

    await act(async () => {
      await r.current.handleImport();
    });

    expect(expenseOps.handleBulkExpenseImport).toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.any(String) }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('returns to preview with an error rather than closing on failure', async () => {
    // Closing would throw away everything the user just mapped.
    expenseOps.handleBulkExpenseImport.mockRejectedValue(new Error('down'));
    const r = await reachPreview();

    await act(async () => {
      await r.current.handleImport();
    });

    expect(r.current.step).toBe('preview');
    expect(r.current.importError).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not call the income import when there is nothing to import', async () => {
    const r = await reachPreview();

    await act(async () => {
      await r.current.handleImport();
    });

    expect(incomeOps.handleBulkIncomeImport).not.toHaveBeenCalled();
  });

  it('clears the error when going back to mapping', async () => {
    expenseOps.handleBulkExpenseImport.mockRejectedValue(new Error('down'));
    const r = await reachPreview();
    await act(async () => {
      await r.current.handleImport();
    });
    expect(r.current.importError).toBeTruthy();

    act(() => r.current.handleBackToMapping());

    expect(r.current.importError).toBeNull();
    expect(r.current.step).toBe('mapping');
  });
});

describe('retrying a partly saved import', () => {
  // One expense and one income, with no category to map.
  const MIXED_QIF = [
    '!Type:Bank',
    'D08/01/2026',
    'T-12.34',
    'PSupermarket',
    '^',
    'D08/02/2026',
    'T2400.00',
    'PAcme Ltd',
    '^',
  ].join('\n');

  const reachMixedPreview = async () => {
    const r = render();
    await dropFile(r, 'statement.qif', MIXED_QIF);
    await waitFor(() => expect(r.current.step).toBe('preview'));

    return r;
  };

  // The halves are two inserts. When the income insert fails the expenses are
  // already saved, and importing again used to send them a second time.
  it('does not send the expenses again once they are saved', async () => {
    incomeOps.handleBulkIncomeImport.mockRejectedValueOnce(new Error('down'));
    const r = await reachMixedPreview();

    await act(async () => {
      await r.current.handleImport();
    });
    await act(async () => {
      await r.current.handleImport();
    });

    expect(expenseOps.handleBulkExpenseImport).toHaveBeenCalledTimes(1);
    expect(incomeOps.handleBulkIncomeImport).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says which half is already saved', async () => {
    incomeOps.handleBulkIncomeImport.mockRejectedValueOnce(new Error('down'));
    const r = await reachMixedPreview();

    await act(async () => {
      await r.current.handleImport();
    });

    expect(r.current.importError).toContain('import.partialImportError');
  });

  it('starts over for a new file', async () => {
    incomeOps.handleBulkIncomeImport.mockRejectedValueOnce(new Error('down'));
    const r = await reachMixedPreview();
    await act(async () => {
      await r.current.handleImport();
    });

    act(() => r.current.resetState());
    await dropFile(r, 'next.qif', MIXED_QIF);
    await waitFor(() => expect(r.current.step).toBe('preview'));
    await act(async () => {
      await r.current.handleImport();
    });

    expect(expenseOps.handleBulkExpenseImport).toHaveBeenCalledTimes(2);
  });
});

describe('closing', () => {
  it('resets everything so the next open starts clean', async () => {
    const r = render();
    await dropFile(r, 'statement.csv', CSV);
    await waitFor(() => expect(r.current.step).toBe('mapping'));

    act(() => r.current.handleClose());

    expect(r.current.step).toBe('upload');
    expect(r.current.csvPreview).toBeNull();
    expect(r.current.validRows).toEqual([]);
    expect(r.current.unmatchedCategories).toEqual([]);
    expect(onClose).toHaveBeenCalled();
  });
});
