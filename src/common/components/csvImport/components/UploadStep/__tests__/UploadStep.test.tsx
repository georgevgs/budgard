import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import UploadStep from '@/common/components/csvImport/components/UploadStep/UploadStep';

const makeFile = () => new File(['a,b'], 'statement.csv', { type: 'text/csv' });

const renderStep = () => {
  const onFile = vi.fn();
  const view = render(<UploadStep onFile={onFile} />);
  const zone = view.container.firstElementChild as HTMLElement;

  return { ...view, onFile, zone };
};

describe('UploadStep', () => {
  it('highlights the zone while a file is dragged over and clears it on leave', () => {
    const { zone } = renderStep();

    fireEvent.dragOver(zone);
    expect(zone.className).toContain('border-primary-ink');

    fireEvent.dragLeave(zone);
    expect(zone.className).toContain('border-muted-foreground/25');
    expect(zone.className).not.toContain('border-primary-ink');
  });

  it('hands the first dropped file up, clears the highlight and takes over the drop', () => {
    const { zone, onFile } = renderStep();
    const file = makeFile();

    fireEvent.dragOver(zone);
    const wasNotPrevented = fireEvent.drop(zone, {
      dataTransfer: { files: [file] },
    });

    expect(onFile).toHaveBeenCalledTimes(1);
    expect(onFile).toHaveBeenCalledWith(file);
    expect(wasNotPrevented).toBe(false);
    expect(zone.className).not.toContain('border-primary-ink');
  });

  it('ignores a drop that carries no file', () => {
    const { zone, onFile } = renderStep();

    fireEvent.drop(zone, { dataTransfer: { files: [] } });

    expect(onFile).not.toHaveBeenCalled();
  });

  it('hands up the file chosen through the input', () => {
    const { container, onFile } = renderStep();
    const file = makeFile();
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;

    fireEvent.change(input, { target: { files: [file] } });

    expect(onFile).toHaveBeenCalledWith(file);
    expect(input.getAttribute('accept')).toBe('.csv,.ofx,.qfx,.qif');
  });
});
