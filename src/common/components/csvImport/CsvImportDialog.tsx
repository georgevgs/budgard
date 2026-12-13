import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';
import { useDataConfig } from '@/common/contexts/DataContext';
import { useCsvImportFlow } from '@/common/components/csvImport/hooks/useCsvImportFlow';
import { CsvMappingStep } from '@/common/components/csvImport/CsvMappingStep';
import ImportingStep from '@/common/components/csvImport/components/ImportingStep/ImportingStep';
import PreviewStep from '@/common/components/csvImport/components/PreviewStep/PreviewStep';
import UploadStep from '@/common/components/csvImport/components/UploadStep/UploadStep';

type CsvImportDialogProps = {
  open: boolean;
  onClose: () => void;
};

export const CsvImportDialog = ({ open, onClose }: CsvImportDialogProps) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useDataConfig();
  const flow = useCsvImportFlow(onClose);

  return (
    <Dialog open={open} onOpenChange={flow.handleClose}>
      <DialogContent
        className="sm:max-w-[550px] p-0 gap-0"
        aria-describedby={undefined}
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-3 pb-2 sm:hidden">
          <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full" />
        </div>

        {/* Scrollable content */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-4"
          style={{ touchAction: 'pan-y' }}
        >
          <DialogHeader className="px-10 pt-2 pb-7 sm:pt-0 sm:pl-0">
            <DialogTitle className="text-xl">{t('import.title')}</DialogTitle>
          </DialogHeader>

          <ImportStep flow={flow} currency={defaultCurrency} />
        </div>
      </DialogContent>
    </Dialog>
  );
};

type CsvFlow = ReturnType<typeof useCsvImportFlow>;

type ImportStepProps = {
  flow: CsvFlow;
  currency: string;
};

const ImportStep = ({ flow, currency }: ImportStepProps) => {
  const { t } = useTranslation();

  if ('upload' === flow.step) {
    return <UploadStep onFile={flow.handleFile} />;
  } else if ('mapping' === flow.step && null !== flow.csvPreview) {
    return (
      <CsvMappingStep
        csvPreview={flow.csvPreview}
        columnMapping={flow.columnMapping}
        shouldSkipIncome={flow.shouldSkipIncome}
        updateColumnMapping={flow.updateColumnMapping}
        setShouldSkipIncome={flow.setShouldSkipIncome}
        onBack={flow.resetState}
        onContinue={flow.handleProceedToPreview}
        t={t}
      />
    );
  } else if ('preview' === flow.step) {
    return (
      <PreviewStep
        validRows={flow.validRows}
        errors={flow.errors}
        skippedIncomeCount={flow.skippedIncomeCount}
        unmatchedCategories={flow.unmatchedCategories}
        categories={flow.categories}
        categoryMappings={flow.categoryMappings}
        importError={flow.importError}
        currency={currency}
        onCategoryMap={flow.handleCategoryMapping}
        onImport={flow.handleImport}
        onBack={flow.handleBackToMapping}
      />
    );
  } else if ('importing' === flow.step) {
    return <ImportingStep rowCount={flow.validRows.length} />;
  } else {
    return null;
  }
};
