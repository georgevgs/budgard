import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';

vi.mock('@/common/api/receiptService', () => ({ downloadReceipt: vi.fn() }));
vi.mock('@/config/sentry', () => ({ captureException: vi.fn() }));

import ReceiptViewer from '@/pages/activity/components/ReceiptViewer/ReceiptViewer';
import { downloadReceipt } from '@/common/api/receiptService';

const mockedDownloadReceipt = vi.mocked(downloadReceipt);

const createDeferredBlob = () => {
  const deferred: {
    resolve: (blob: Blob) => void;
    reject: (error: Error) => void;
  } = { resolve: () => {}, reject: () => {} };
  const promise = new Promise<Blob>((resolve, reject) => {
    deferred.resolve = resolve;
    deferred.reject = reject;
  });

  return { promise, ...deferred };
};

const blobA = new Blob(['a']);
const blobB = new Blob(['b']);

const urlOf = (blob: Blob | MediaSource) => {
  if (blobA === blob) {
    return 'blob:a';
  } else {
    return 'blob:b';
  }
};

const renderViewer = (receiptPath: string, isOpen: boolean) => (
  <ReceiptViewer receiptPath={receiptPath} open={isOpen} onClose={vi.fn()} />
);

describe('ReceiptViewer', () => {
  const createSpy = vi.spyOn(URL, 'createObjectURL');
  const revokeSpy = vi.spyOn(URL, 'revokeObjectURL');

  beforeEach(() => {
    mockedDownloadReceipt.mockReset();
    createSpy.mockReset();
    revokeSpy.mockReset();
    createSpy.mockImplementation(urlOf);
    revokeSpy.mockImplementation(() => {});
  });

  it('does not render content when closed', () => {
    render(renderViewer('r.png', false));

    expect(screen.queryByText('receipt.viewReceipt')).not.toBeInTheDocument();
    expect(mockedDownloadReceipt).not.toHaveBeenCalled();
  });

  it('renders the receipt image after a successful download', async () => {
    mockedDownloadReceipt.mockResolvedValueOnce(blobA);
    render(renderViewer('r.png', true));

    await waitFor(() =>
      expect(screen.getByAltText('receipt.receiptImage')).toHaveAttribute(
        'src',
        'blob:a',
      ),
    );
  });

  it('shows the error state when the download rejects', async () => {
    mockedDownloadReceipt.mockRejectedValueOnce(new Error('boom'));
    render(renderViewer('r.png', true));

    await waitFor(() =>
      expect(screen.getByText('receipt.loadError')).toBeInTheDocument(),
    );
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('retries a failed download and shows the receipt', async () => {
    mockedDownloadReceipt.mockRejectedValueOnce(new Error('boom'));
    mockedDownloadReceipt.mockResolvedValueOnce(blobA);
    render(renderViewer('r.png', true));

    fireEvent.click(await screen.findByText('common.tryAgain'));

    expect(await screen.findByAltText('receipt.receiptImage')).toHaveAttribute(
      'src',
      'blob:a',
    );
    expect(screen.queryByText('receipt.loadError')).not.toBeInTheDocument();
  });

  it('falls back to the error state when the image fails to decode', async () => {
    mockedDownloadReceipt.mockResolvedValueOnce(blobA);
    render(renderViewer('r.png', true));

    fireEvent.error(await screen.findByAltText('receipt.receiptImage'));

    await waitFor(() =>
      expect(screen.getByText('receipt.loadError')).toBeInTheDocument(),
    );
  });

  it('retries after a decode failure with a fresh download', async () => {
    mockedDownloadReceipt.mockResolvedValueOnce(blobA);
    mockedDownloadReceipt.mockResolvedValueOnce(blobB);
    render(renderViewer('r.png', true));

    fireEvent.error(await screen.findByAltText('receipt.receiptImage'));
    fireEvent.click(await screen.findByText('common.tryAgain'));

    expect(await screen.findByAltText('receipt.receiptImage')).toHaveAttribute(
      'src',
      'blob:b',
    );
    expect(revokeSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:a');
  });

  it('clears a decode failure when the same receipt is reopened', async () => {
    mockedDownloadReceipt.mockResolvedValueOnce(blobA);
    mockedDownloadReceipt.mockResolvedValueOnce(blobB);
    const { rerender } = render(renderViewer('r.png', true));

    fireEvent.error(await screen.findByAltText('receipt.receiptImage'));
    await screen.findByText('receipt.loadError');

    rerender(renderViewer('r.png', false));
    rerender(renderViewer('r.png', true));

    expect(screen.queryByText('receipt.loadError')).not.toBeInTheDocument();
    expect(await screen.findByAltText('receipt.receiptImage')).toHaveAttribute(
      'src',
      'blob:b',
    );
  });

  it('revokes the object url once when closed after loading', async () => {
    mockedDownloadReceipt.mockResolvedValueOnce(blobA);
    const { rerender } = render(renderViewer('r.png', true));
    await screen.findByAltText('receipt.receiptImage');

    rerender(renderViewer('r.png', false));

    expect(revokeSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:a');
    expect(
      screen.queryByAltText('receipt.receiptImage'),
    ).not.toBeInTheDocument();
  });

  it('revokes the object url when unmounted', async () => {
    mockedDownloadReceipt.mockResolvedValueOnce(blobA);
    const { unmount } = render(renderViewer('r.png', true));
    await screen.findByAltText('receipt.receiptImage');

    unmount();

    expect(revokeSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:a');
  });

  it('allocates no object url when closed before the download settles', async () => {
    const download = createDeferredBlob();
    mockedDownloadReceipt.mockReturnValueOnce(download.promise);
    const { rerender } = render(renderViewer('r.png', true));

    rerender(renderViewer('r.png', false));
    await act(async () => {
      download.resolve(blobA);
      await download.promise;
    });

    expect(createSpy).not.toHaveBeenCalled();
    expect(revokeSpy).not.toHaveBeenCalled();
    expect(
      screen.queryByAltText('receipt.receiptImage'),
    ).not.toBeInTheDocument();
  });

  it('ignores a pending download when the receipt is replaced', async () => {
    const first = createDeferredBlob();
    mockedDownloadReceipt.mockReturnValueOnce(first.promise);
    mockedDownloadReceipt.mockResolvedValueOnce(blobB);
    const { rerender } = render(renderViewer('a.png', true));

    rerender(renderViewer('b.png', true));
    expect(await screen.findByAltText('receipt.receiptImage')).toHaveAttribute(
      'src',
      'blob:b',
    );

    await act(async () => {
      first.resolve(blobA);
      await first.promise;
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(blobB);
    expect(screen.getByAltText('receipt.receiptImage')).toHaveAttribute(
      'src',
      'blob:b',
    );
  });

  it('revokes the first url when a loaded receipt is replaced', async () => {
    mockedDownloadReceipt.mockResolvedValueOnce(blobA);
    mockedDownloadReceipt.mockResolvedValueOnce(blobB);
    const { rerender } = render(renderViewer('a.png', true));
    await screen.findByAltText('receipt.receiptImage');

    rerender(renderViewer('b.png', true));

    await waitFor(() =>
      expect(screen.getByAltText('receipt.receiptImage')).toHaveAttribute(
        'src',
        'blob:b',
      ),
    );
    expect(revokeSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:a');
  });
});
