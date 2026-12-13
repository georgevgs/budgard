import { useTranslation } from 'react-i18next';
import AlertCircle from 'lucide-react/dist/esm/icons/alert-circle';
import CheckCircle2 from 'lucide-react/dist/esm/icons/check-circle-2';
import { Button } from '@/common/ui/button';
import ParseErrorsList from '@/common/components/csvImport/components/ParseErrorsList/ParseErrorsList';
import UnmatchedCategories from '@/common/components/csvImport/components/UnmatchedCategories/UnmatchedCategories';
import ValidRowsTable from '@/common/components/csvImport/components/ValidRowsTable/ValidRowsTable';
import type {
  CsvParseError,
  ParsedExpenseRow,
} from '@/common/components/csvImport/utils/csvTypes';
import type { Category } from '@/types/Category';

type PreviewStepProps = {
  validRows: ParsedExpenseRow[];
  errors: CsvParseError[];
  skippedIncomeCount: number;
  unmatchedCategories: string[];
  categories: Category[];
  categoryMappings: Map<string, string | null>;
  importError: string | null;
  currency: string;
  onCategoryMap: (name: string, id: string | null) => void;
  onImport: () => void;
  onBack: () => void;
};

const PreviewStep = ({
  validRows,
  errors,
  skippedIncomeCount,
  unmatchedCategories,
  categories,
  categoryMappings,
  importError,
  currency,
  onCategoryMap,
  onImport,
  onBack,
}: PreviewStepProps) => {
  const { t } = useTranslation();
  const incomeRowCount = validRows.filter((row) => row.isIncome).length;
  const hasImportError = null !== importError && '' !== importError;

  return (
    <div className="flex flex-col space-y-4 pb-4">
      <ImportErrorBanner isVisible={hasImportError} message={importError} />
      <div className="flex flex-wrap gap-4">
        <div className="flex items-center gap-2 text-sm">
          <CheckCircle2 className="h-4 w-4 text-income-ink" />
          <span>{t('import.validRows', { count: validRows.length })}</span>
        </div>
        <SkippedIncomeCount
          isVisible={0 < skippedIncomeCount}
          count={skippedIncomeCount}
        />
        <IncomeRowCount isVisible={0 < incomeRowCount} count={incomeRowCount} />
        <ErrorRowCount isVisible={0 < errors.length} count={errors.length} />
      </div>
      <UnmatchedCategories
        isVisible={0 < unmatchedCategories.length}
        names={unmatchedCategories}
        categories={categories}
        categoryMappings={categoryMappings}
        onCategoryMap={onCategoryMap}
      />
      <ValidRowsTable
        isVisible={0 < validRows.length}
        rows={validRows}
        currency={currency}
      />
      <ParseErrorsList isVisible={0 < errors.length} errors={errors} />
      <div className="flex gap-2 justify-end pt-2 border-t">
        <Button variant="secondary" onClick={onBack}>
          {t('import.back')}
        </Button>
        <Button onClick={onImport} disabled={0 === validRows.length}>
          {t('import.importButton', { count: validRows.length })}
        </Button>
      </div>
    </div>
  );
};

export default PreviewStep;

const ImportErrorBanner = ({
  isVisible,
  message,
}: {
  isVisible: boolean;
  message: string | null;
}) => {
  if (isVisible) {
    return (
      <div className="flex items-center gap-2 p-3 rounded-md bg-tile border border-tile-ring">
        <AlertCircle className="h-4 w-4 text-destructive-ink shrink-0" />
        <p className="text-sm text-destructive-ink">{message}</p>
      </div>
    );
  } else {
    return null;
  }
};

const SkippedIncomeCount = ({
  isVisible,
  count,
}: {
  isVisible: boolean;
  count: number;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>{t('import.skippedIncome', { count })}</span>
      </div>
    );
  } else {
    return null;
  }
};

const IncomeRowCount = ({
  isVisible,
  count,
}: {
  isVisible: boolean;
  count: number;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="flex items-center gap-2 text-sm text-income-ink">
        <span>{t('import.incomeRows', { count })}</span>
      </div>
    );
  } else {
    return null;
  }
};

const ErrorRowCount = ({
  isVisible,
  count,
}: {
  isVisible: boolean;
  count: number;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <AlertCircle className="h-4 w-4 text-destructive-ink" />
        <span>{t('import.errorRows', { count })}</span>
      </div>
    );
  } else {
    return null;
  }
};
