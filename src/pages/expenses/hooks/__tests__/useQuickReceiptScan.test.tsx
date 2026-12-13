import type { ChangeEvent } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useQuickReceiptScan } from '@/pages/expenses/hooks/useQuickReceiptScan';
import type { ParsedReceipt } from '@/pages/expenses/utils/receiptParse';

const mockRunReceiptOcr = vi.fn();
const mockCancel = vi.fn();
const mockToast = vi.fn();
const mockOpenUpgrade = vi.fn();
let mockIsPro = true;

vi.mock('@/pages/expenses/utils/ocr', () => ({
  runReceiptOcr: (...args: unknown[]) => mockRunReceiptOcr(...args),
  resolveOcrLanguages: () => 'eng',
}));

vi.mock('@/common/contexts/SubscriptionContext', () => ({
  useSubscription: () => ({ isPro: mockIsPro }),
}));

vi.mock('@/common/contexts/UpgradeDialogContext', () => ({
  useUpgradeDialog: () => ({ openUpgradeWithReason: mockOpenUpgrade }),
}));

vi.mock('@/common/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
  // The Pro gate toasts through the module-level export, not the hook. Called
  // lazily: this factory is hoisted above `const mockToast`, so referencing it
  // eagerly would throw at import time.
  toast: (...args: unknown[]) => mockToast(...args),
}));

type ScanHarnessProps = {
  isOpen: boolean;
  onPrefill: (parsed: ParsedReceipt) => number;
};

const onPrefill = vi.fn((_parsed: ParsedReceipt) => 3);
const receipt = new File(['receipt'], 'receipt.jpg', { type: 'image/jpeg' });

const renderScan = (initial?: Partial<ScanHarnessProps>) => {
  const props: ScanHarnessProps = {
    isOpen: true,
    onPrefill,
    ...initial,
  };

  return renderHook(
    (current: ScanHarnessProps) => useQuickReceiptScan(current),
    { initialProps: props },
  );
};

const selectFile = (
  handler: (event: ChangeEvent<HTMLInputElement>) => void,
) => {
  const event = {
    target: { files: [receipt], value: 'receipt.jpg' },
  } as unknown as ChangeEvent<HTMLInputElement>;

  handler(event);
};

const mockDeferredRun = () => {
  const deferred = { resolve: (_text: string | null) => undefined as void };
  mockRunReceiptOcr.mockReturnValueOnce({
    promise: new Promise<string | null>((resolve) => {
      deferred.resolve = resolve;
    }),
    cancel: mockCancel,
  });

  return (text: string | null) => deferred.resolve(text);
};

beforeEach(() => {
  vi.clearAllMocks();
  mockIsPro = true;
  mockRunReceiptOcr.mockReturnValue({
    promise: Promise.resolve('SHOP\n01/02/2026\nTOTAL 12,50'),
    cancel: mockCancel,
  });
});

describe('useQuickReceiptScan', () => {
  it('gates camera access for free users', () => {
    mockIsPro = false;
    const { result } = renderScan();

    act(() => result.current.openPicker());

    expect(mockOpenUpgrade).toHaveBeenCalled();
    expect(mockRunReceiptOcr).not.toHaveBeenCalled();
  });

  it('attaches a valid image and hands the parsed receipt to onPrefill', async () => {
    const { result } = renderScan();

    await act(async () => selectFile(result.current.handleChange));

    expect(onPrefill).toHaveBeenCalledTimes(1);
    expect(onPrefill).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 12.5, merchant: 'SHOP' }),
    );
    expect(mockToast).toHaveBeenCalledWith({
      description: 'receipt.scanSuccess',
    });
    expect(result.current.receiptOptions).toEqual({
      receiptFile: receipt,
      shouldRemoveExistingReceipt: false,
      existingReceiptPath: null,
    });
  });

  it('calls the latest onPrefill when the scan finishes', async () => {
    const resolveText = mockDeferredRun();
    const latestPrefill = vi.fn((_parsed: ParsedReceipt) => 1);
    const { result, rerender } = renderScan();

    act(() => selectFile(result.current.handleChange));
    rerender({ isOpen: true, onPrefill: latestPrefill });
    await act(async () => resolveText('SHOP\nTOTAL 12,50'));

    expect(latestPrefill).toHaveBeenCalledTimes(1);
    expect(onPrefill).not.toHaveBeenCalled();
  });

  it('stays scanning until the newest of two scans finishes', async () => {
    const resolveFirst = mockDeferredRun();
    const resolveSecond = mockDeferredRun();
    const { result } = renderScan();

    act(() => selectFile(result.current.handleChange));
    act(() => selectFile(result.current.handleChange));
    await act(async () => resolveFirst(null));

    expect(result.current.isScanning).toBe(true);

    await act(async () => resolveSecond('SHOP\nTOTAL 12,50'));

    expect(result.current.isScanning).toBe(false);
  });

  it('rejects unsupported files before OCR starts', () => {
    const { result } = renderScan();
    const invalid = new File(['text'], 'receipt.txt', { type: 'text/plain' });
    const event = {
      target: { files: [invalid], value: 'receipt.txt' },
    } as unknown as ChangeEvent<HTMLInputElement>;

    act(() => result.current.handleChange(event));

    expect(mockRunReceiptOcr).not.toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith({
      variant: 'destructive',
      description: 'receipt.invalidType',
    });
  });

  it('cancels work and clears the attachment when Quick Add closes', async () => {
    const resolveText = mockDeferredRun();
    mockCancel.mockImplementation(async () => resolveText(null));
    const { result, rerender } = renderScan();

    act(() => selectFile(result.current.handleChange));
    rerender({ isOpen: false, onPrefill });

    expect(mockCancel).toHaveBeenCalled();
    expect(result.current.receiptFile).toBeNull();
    expect(result.current.isScanning).toBe(false);
  });
});
