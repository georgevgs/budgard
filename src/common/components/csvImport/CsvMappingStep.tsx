import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import { Button } from '@/common/ui/button';
import type { TranslateFunction } from '@/constants/translate';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/ui/select';
import { Switch } from '@/common/ui/switch';
import { Label } from '@/common/ui/label';
import { cn } from '@/constants/utils';
import type {
  ColumnMapping,
  CsvPreviewData,
} from '@/common/components/csvImport/utils/csvTypes';
import { SHEET_BUTTON } from '@/constants/sheetButton';

type CsvMappingStepProps = {
  csvPreview: CsvPreviewData;
  columnMapping: ColumnMapping;
  shouldSkipIncome: boolean;
  updateColumnMapping: (
    field: keyof ColumnMapping,
    value: number | null,
  ) => void;
  setShouldSkipIncome: (value: boolean) => void;
  onBack: () => void;
  onContinue: () => void;
  t: TranslateFunction;
};

// Which column of the file is the date, the description, the amount and
// (optionally) the category, with a live sample of the file underneath so the
// answer can be checked rather than guessed.
export const CsvMappingStep = ({
  csvPreview,
  columnMapping,
  shouldSkipIncome,
  updateColumnMapping,
  setShouldSkipIncome,
  onBack,
  onContinue,
  t,
}: CsvMappingStepProps) => {
  const headers = csvPreview.headers;

  return (
    <div className="flex flex-col space-y-4 pb-4">
      <p className="text-sm text-muted-foreground">
        {t('import.mappingDescription')}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <ColumnSelect
          idPrefix="date"
          label={t('import.dateColumn')}
          value={columnMapping.dateColumn.toString()}
          headers={headers}
          onChange={(value) =>
            updateColumnMapping('dateColumn', parseInt(value))
          }
          t={t}
        />
        <ColumnSelect
          idPrefix="desc"
          label={t('import.descriptionColumn')}
          value={columnMapping.descriptionColumn.toString()}
          headers={headers}
          onChange={(value) =>
            updateColumnMapping('descriptionColumn', parseInt(value))
          }
          t={t}
        />
        <ColumnSelect
          idPrefix="amount"
          label={t('import.amountColumn')}
          value={columnMapping.amountColumn.toString()}
          headers={headers}
          onChange={(value) =>
            updateColumnMapping('amountColumn', parseInt(value))
          }
          t={t}
        />
        <ColumnSelect
          idPrefix="cat"
          label={t('import.categoryColumn')}
          value={columnMapping.categoryColumn?.toString() ?? NO_COLUMN}
          headers={headers}
          noneLabel={t('import.noCategory')}
          onChange={(value) =>
            updateColumnMapping(
              'categoryColumn',
              parseCategoryColumnValue(value),
            )
          }
          t={t}
        />
      </div>

      <div className="flex items-center justify-between gap-4 rounded-2xl bg-muted/50 px-4 py-3">
        <div className="space-y-0.5">
          <Label className="text-sm">{t('import.skipIncome')}</Label>
          <p className="text-xs text-muted-foreground">
            {t('import.skipIncomeDescription')}
          </p>
        </div>
        <Switch
          checked={shouldSkipIncome}
          onCheckedChange={setShouldSkipIncome}
        />
      </div>

      <SampleTable
        csvPreview={csvPreview}
        columnMapping={columnMapping}
        t={t}
      />

      <div className="flex flex-wrap gap-3 border-t border-border/50 pt-4 sm:justify-end">
        <Button variant="secondary" className={SHEET_BUTTON} onClick={onBack}>
          {t('import.back')}
        </Button>
        <Button className={SHEET_BUTTON} onClick={onContinue}>
          {t('import.continue')}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

// Radix Select cannot hold an empty string as a value, so "no column" needs a
// sentinel of its own.
const NO_COLUMN = '_none';

type ColumnSelectProps = {
  idPrefix: string;
  label: string;
  value: string;
  headers: string[];
  noneLabel?: string;
  onChange: (value: string) => void;
  t: TranslateFunction;
};

const ColumnSelect = ({
  idPrefix,
  label,
  value,
  headers,
  noneLabel,
  onChange,
  t,
}: ColumnSelectProps) => {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {renderNoneOption(noneLabel)}
          {headers.map((header, index) => (
            <SelectItem key={`${idPrefix}-${index}`} value={index.toString()}>
              {columnLabel(header, index, t)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

const renderNoneOption = (noneLabel?: string) => {
  if (!noneLabel) {
    return null;
  }

  return <SelectItem value={NO_COLUMN}>{noneLabel}</SelectItem>;
};

type SampleTableProps = {
  csvPreview: CsvPreviewData;
  columnMapping: ColumnMapping;
  t: TranslateFunction;
};

const SampleTable = ({ csvPreview, columnMapping, t }: SampleTableProps) => {
  return (
    <div className="flex flex-col">
      <p className="text-sm font-medium mb-2">
        {t('import.sampleData', { count: csvPreview.totalRows })}
      </p>
      <div className="overflow-auto border rounded-md text-xs max-h-48">
        <table className="w-full">
          <thead className="bg-muted sticky top-0">
            <tr>
              {csvPreview.headers.map((header, index) => (
                <th
                  key={`th-${index}`}
                  className="px-2 py-1 text-left font-medium whitespace-nowrap"
                >
                  {shortColumnLabel(header, index, t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {csvPreview.sampleRows.map((row, rowIndex) => (
              <tr key={`row-${rowIndex}`} className="border-t">
                {row.map((cell, cellIndex) => (
                  <td
                    key={`cell-${rowIndex}-${cellIndex}`}
                    className={cn(
                      'px-2 py-1 truncate max-w-[120px]',
                      isMappedColumn(cellIndex, columnMapping) &&
                        'bg-muted/50 font-medium text-primary-ink',
                    )}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const parseCategoryColumnValue = (v: string): number | null => {
  if (v === NO_COLUMN) {
    return null;
  }

  return parseInt(v);
};

const columnLabel = (
  header: string,
  idx: number,
  t: TranslateFunction,
): string => {
  if (header) {
    return header;
  }

  return t('import.columnN', { n: idx + 1 });
};

const shortColumnLabel = (
  header: string,
  idx: number,
  t: TranslateFunction,
): string => {
  if (header) {
    return header;
  }

  return t('import.colN', { n: idx + 1 });
};

const isMappedColumn = (cellIdx: number, mapping: ColumnMapping): boolean => {
  if (cellIdx === mapping.dateColumn) {
    return true;
  }
  if (cellIdx === mapping.descriptionColumn) {
    return true;
  }
  if (cellIdx === mapping.amountColumn) {
    return true;
  }
  if (cellIdx === mapping.categoryColumn) {
    return true;
  }

  return false;
};
