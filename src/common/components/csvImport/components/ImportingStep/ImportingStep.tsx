import { useTranslation } from 'react-i18next';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';

type ImportingStepProps = {
  rowCount: number;
};

const ImportingStep = ({ rowCount }: ImportingStepProps) => {
  const { t } = useTranslation();

  return (
    <div className="py-8 text-center pb-4">
      <Loader2 className="h-10 w-10 mx-auto mb-4 text-muted-foreground animate-spin" />
      <p className="text-sm text-muted-foreground">
        {t('import.importing', { count: rowCount })}
      </p>
    </div>
  );
};

export default ImportingStep;
