import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PreviewStep from '@/common/components/csvImport/components/PreviewStep/PreviewStep';
import type {
  CsvParseError,
  ParsedExpenseRow,
} from '@/common/components/csvImport/utils/csvTypes';

vi.mock('@/common/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
  }: {
    value: string;
    onValueChange: (value: string) => void;
  }) => (
    <div>
      <span data-testid="current-value">{value}</span>
      <button type="button" onClick={() => onValueChange('_skip')}>
        pick skip
      </button>
      <button type="button" onClick={() => onValueChange('cat-1')}>
        pick category
      </button>
    </div>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: () => null,
  SelectItem: () => null,
}));

const makeRow = (
  overrides: Partial<ParsedExpenseRow> = {},
): ParsedExpenseRow => ({
  date: '2026-08-01',
  description: 'Coffee',
  categoryName: 'Food',
  amount: 3.5,
  rowNumber: 2,
  isIncome: false,
  ...overrides,
});

const makeRows = (count: number): ParsedExpenseRow[] =>
  Array.from({ length: count }, (_, index) =>
    makeRow({ description: `Row ${index}`, rowNumber: index + 2 }),
  );

const makeErrors = (count: number): CsvParseError[] =>
  Array.from({ length: count }, (_, index) => ({
    rowNumber: index + 2,
    field: 'date',
    messageKey: 'import.rowErrors.date',
    rawValue: 'x',
  }));

const renderStep = (
  overrides: Partial<Parameters<typeof PreviewStep>[0]> = {},
) => {
  const callbacks = {
    onCategoryMap: vi.fn(),
    onImport: vi.fn(),
    onBack: vi.fn(),
  };

  render(
    <PreviewStep
      validRows={[makeRow()]}
      errors={[]}
      skippedIncomeCount={0}
      unmatchedCategories={[]}
      categories={[]}
      categoryMappings={new Map()}
      importError={null}
      currency="EUR"
      {...callbacks}
      {...overrides}
    />,
  );

  return callbacks;
};

describe('PreviewStep', () => {
  it('shows only the counts that are above zero', () => {
    renderStep();

    expect(screen.getByText('import.validRows')).toBeTruthy();
    expect(screen.queryByText('import.skippedIncome')).toBeNull();
    expect(screen.queryByText('import.incomeRows')).toBeNull();
    expect(screen.queryByText('import.errorRows')).toBeNull();
  });

  it('shows every count when each is above zero', () => {
    renderStep({
      validRows: [makeRow({ isIncome: true })],
      skippedIncomeCount: 2,
      errors: makeErrors(1),
    });

    expect(screen.getByText('import.skippedIncome')).toBeTruthy();
    expect(screen.getByText('import.incomeRows')).toBeTruthy();
    expect(screen.getByText('import.errorRows')).toBeTruthy();
  });

  it('shows the import error only when it has text', () => {
    renderStep({ importError: 'Failed' });
    expect(screen.getByText('Failed')).toBeTruthy();
  });

  it('shows no import error for an empty message', () => {
    renderStep({ importError: '' });
    expect(screen.queryByText('Failed')).toBeNull();
    expect(document.querySelector('.border-tile-ring')).toBeNull();
  });

  it('shows no import error for a null message', () => {
    renderStep({ importError: null });
    expect(document.querySelector('.border-tile-ring')).toBeNull();
  });

  it('lists the first 50 rows and says there are more', () => {
    renderStep({ validRows: makeRows(51) });

    expect(screen.getAllByRole('row')).toHaveLength(51);
    expect(screen.getByText('import.showingFirst')).toBeTruthy();
  });

  it('gives no note for exactly 50 rows', () => {
    renderStep({ validRows: makeRows(50) });

    expect(screen.queryByText('import.showingFirst')).toBeNull();
  });

  it('prints a dash for a row with no category and formats the amount in the currency', () => {
    renderStep({
      validRows: [makeRow({ categoryName: '', amount: 3.5 })],
      currency: 'EUR',
    });

    expect(screen.getByText('-')).toBeTruthy();
    expect(screen.getByText('3,50€')).toBeTruthy();
  });

  it('lists the first 10 parse errors and counts the rest', () => {
    renderStep({ errors: makeErrors(11) });

    expect(screen.getAllByText(/import\.errorRow:/)).toHaveLength(10);
    expect(screen.getByText('import.moreErrors')).toBeTruthy();
  });

  it('gives no more-errors note for exactly 10 errors', () => {
    renderStep({ errors: makeErrors(10) });

    expect(screen.queryByText('import.moreErrors')).toBeNull();
  });

  it('disables the import button when nothing is valid', () => {
    renderStep({ validRows: [] });

    const button = screen.getByRole('button', { name: 'import.importButton' });
    expect(button.hasAttribute('disabled')).toBe(true);
  });

  it('wires both buttons', () => {
    const { onImport, onBack } = renderStep();

    fireEvent.click(
      screen.getByRole('button', { name: 'import.importButton' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'import.back' }));

    expect(onImport).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('maps a skipped category back to null', () => {
    const { onCategoryMap } = renderStep({ unmatchedCategories: ['Gym'] });

    expect(screen.getByTestId('current-value').textContent).toBe('_skip');

    fireEvent.click(screen.getByText('pick skip'));
    expect(onCategoryMap).toHaveBeenCalledWith('Gym', null);

    fireEvent.click(screen.getByText('pick category'));
    expect(onCategoryMap).toHaveBeenCalledWith('Gym', 'cat-1');
  });

  it('shows the mapped category id as the current value', () => {
    renderStep({
      unmatchedCategories: ['Gym'],
      categoryMappings: new Map([['Gym', 'cat-1']]),
    });

    expect(screen.getByTestId('current-value').textContent).toBe('cat-1');
  });
});
