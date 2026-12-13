import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useReceiptOcr,
  type ReceiptOcrResult,
} from '@/pages/expenses/hooks/useReceiptOcr';

const mockRunReceiptOcr = vi.fn();
const mockCancel = vi.fn();
const mockToast = vi.fn();
const mockTrackProductEvent = vi.fn();

vi.mock('@/pages/expenses/utils/ocr', () => ({
  runReceiptOcr: (...args: unknown[]) => mockRunReceiptOcr(...args),
  resolveOcrLanguages: () => 'eng',
}));

vi.mock('@/common/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

vi.mock('@/common/api/productEventService', () => ({
  trackProductEvent: (...args: unknown[]) => mockTrackProductEvent(...args),
}));

const receipt = new File(['data'], 'receipt.jpg', { type: 'image/jpeg' });

type Deferred = {
  resolve: (text: string | null) => void;
  reject: (error: Error) => void;
};

const startDeferredRun = (): Deferred => {
  const deferred: Deferred = {
    resolve: () => undefined,
    reject: () => undefined,
  };
  mockRunReceiptOcr.mockReturnValueOnce({
    promise: new Promise<string | null>((resolve, reject) => {
      deferred.resolve = resolve;
      deferred.reject = reject;
    }),
    cancel: mockCancel,
  });

  return deferred;
};

const mockOcrText = (text: string | null) => {
  mockRunReceiptOcr.mockReturnValue({
    promise: Promise.resolve(text),
    cancel: mockCancel,
  });
};

const scanInAct = async (scan: (file: File) => Promise<ReceiptOcrResult>) => {
  const outcomes: ReceiptOcrResult[] = [];

  await act(async () => {
    outcomes.push(await scan(receipt));
  });

  return outcomes[0];
};

beforeEach(() => {
  vi.clearAllMocks();
  mockOcrText('SHOP\nTOTAL 12,50');
});

describe('useReceiptOcr', () => {
  it('returns the parsed receipt and settles on success', async () => {
    const { result } = renderHook(() => useReceiptOcr());
    const outcome = await scanInAct(result.current.scan);

    expect('success' === outcome.status).toBe(true);
    if ('success' === outcome.status) {
      expect(outcome.parsed.amount).toBe(12.5);
    }
    expect(result.current.status).toBe('success');
    expect(result.current.progress).toBe(0);
    expect(mockTrackProductEvent).toHaveBeenCalledTimes(1);
  });

  it('reports an error with a destructive toast', async () => {
    mockRunReceiptOcr.mockReturnValue({
      promise: Promise.reject(new Error('network')),
      cancel: mockCancel,
    });
    const { result } = renderHook(() => useReceiptOcr());
    const outcome = await scanInAct(result.current.scan);

    expect(outcome).toEqual({ status: 'error' });
    expect(result.current.status).toBe('error');
    expect(mockToast).toHaveBeenCalledWith({
      variant: 'destructive',
      description: 'receipt.scanFailed',
    });
  });

  it('stays silent when the run was cancelled', async () => {
    mockOcrText(null);
    const { result } = renderHook(() => useReceiptOcr());
    const outcome = await scanInAct(result.current.scan);

    expect(outcome).toEqual({ status: 'idle' });
    expect(result.current.status).toBe('idle');
    expect(mockToast).not.toHaveBeenCalled();
    expect(mockTrackProductEvent).not.toHaveBeenCalled();
  });

  it('is loading while the run is pending', async () => {
    const run = startDeferredRun();
    const { result } = renderHook(() => useReceiptOcr());

    act(() => {
      void result.current.scan(receipt);
    });

    expect(result.current.status).toBe('loading');

    await act(async () => run.resolve('SHOP\nTOTAL 12,50'));

    expect(result.current.status).toBe('success');
  });

  it('keeps loading when a superseded run settles late', async () => {
    const runA = startDeferredRun();
    const runB = startDeferredRun();
    const { result } = renderHook(() => useReceiptOcr());

    act(() => {
      void result.current.scan(receipt);
    });
    act(() => {
      void result.current.scan(receipt);
    });
    await act(async () => runA.resolve(null));

    expect(result.current.status).toBe('loading');

    await act(async () => runB.resolve('SHOP\nTOTAL 12,50'));

    expect(result.current.status).toBe('success');
  });

  it('returns to idle at once when cancelled mid run', () => {
    startDeferredRun();
    const { result } = renderHook(() => useReceiptOcr());

    act(() => {
      void result.current.scan(receipt);
    });
    act(() => result.current.cancel());

    expect(result.current.status).toBe('idle');
    expect(mockCancel).toHaveBeenCalledTimes(1);
  });

  it('cancels a running scan on unmount', () => {
    startDeferredRun();
    const { result, unmount } = renderHook(() => useReceiptOcr());

    act(() => {
      void result.current.scan(receipt);
    });
    unmount();

    expect(mockCancel).toHaveBeenCalledTimes(1);
  });

  it('announces how many fields were filled', () => {
    const { result } = renderHook(() => useReceiptOcr());

    act(() => result.current.announceFilled(0));
    expect(mockToast).toHaveBeenLastCalledWith({
      description: 'receipt.scanNoData',
    });

    act(() => result.current.announceFilled(2));
    expect(mockToast).toHaveBeenLastCalledWith({
      description: 'receipt.scanSuccess',
    });
  });
});
