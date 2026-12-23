import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReceiptUpload } from '@/pages/expenses/components/ReceiptUpload';

const onRemoveExisting = vi.fn();

const Harness = ({ currentReceiptPath }: { currentReceiptPath?: string }) => {
  const [file, setFile] = useState<File | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const handleRemoveExisting = () => {
    onRemoveExisting();
    setIsRemoving(true);
  };

  return (
    <ReceiptUpload
      currentReceiptPath={currentReceiptPath}
      selectedFile={file}
      isRemoving={isRemoving}
      onFileSelect={setFile}
      onRemoveExisting={handleRemoveExisting}
    />
  );
};

const photo = (name: string) =>
  new File(['image'], name, { type: 'image/png' });

const choose = (container: HTMLElement, file: File) => {
  fireEvent.change(fileInput(container), { target: { files: [file] } });
};

const fileInput = (container: HTMLElement): HTMLInputElement => {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (null === input) {
    throw new Error('The file input is missing');
  }

  return input;
};

describe('ReceiptUpload', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:receipt');
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    onRemoveExisting.mockClear();
  });

  it('chooses, changes and removes a photo', () => {
    const { container } = render(<Harness />);

    choose(container, photo('first.png'));
    expect(screen.getByText('first.png')).toBeInTheDocument();
    expect(screen.getByAltText('receipt.receiptImage')).toHaveAttribute(
      'src',
      'blob:receipt',
    );

    choose(container, photo('second.png'));
    expect(screen.getByText('second.png')).toBeInTheDocument();
    expect(screen.queryByText('first.png')).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'receipt.removeReceipt' }),
    );
    expect(screen.getByText('receipt.addReceipt')).toBeInTheDocument();
    expect(onRemoveExisting).not.toHaveBeenCalled();
  });

  it('removes the photo already saved with the expense', () => {
    render(<Harness currentReceiptPath="user-1/receipt.webp" />);

    fireEvent.click(
      screen.getByRole('button', { name: 'receipt.removeReceipt' }),
    );

    expect(onRemoveExisting).toHaveBeenCalledOnce();
    expect(screen.getByText('receipt.addReceipt')).toBeInTheDocument();
  });

  it('refuses a file that is not an image', () => {
    const { container } = render(<Harness />);

    choose(container, new File(['text'], 'notes.txt', { type: 'text/plain' }));

    expect(screen.queryByText('notes.txt')).toBeNull();
    expect(screen.getByText('receipt.addReceipt')).toBeInTheDocument();
  });
});
