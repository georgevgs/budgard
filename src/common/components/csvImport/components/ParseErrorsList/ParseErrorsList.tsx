import { useTranslation } from 'react-i18next';
import X from 'lucide-react/dist/esm/icons/x';
import type { CsvParseError } from '@/common/components/csvImport/utils/csvTypes';

type ParseErrorsListProps = {
  isVisible: boolean;
  errors: CsvParseError[];
};

const ParseErrorsList = ({ isVisible, errors }: ParseErrorsListProps) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium text-destructive-ink">
          {t('import.errors')}
        </p>
        <div className="max-h-24 overflow-y-auto space-y-1">
          {errors.slice(0, ERROR_LIST_LIMIT).map((error) => (
            <div
              key={error.rowNumber}
              className="flex items-start gap-2 text-xs text-destructive-ink"
            >
              <X className="h-3 w-3 mt-0.5 shrink-0" />
              <span>
                {t('import.errorRow', { row: error.rowNumber })}:{' '}
                {t(error.messageKey, error.messageParams)}
              </span>
            </div>
          ))}
          <MoreErrorsNote
            isVisible={ERROR_LIST_LIMIT < errors.length}
            total={errors.length}
          />
        </div>
      </div>
    );
  } else {
    return null;
  }
};

export default ParseErrorsList;

const ERROR_LIST_LIMIT = 10;

const MoreErrorsNote = ({
  isVisible,
  total,
}: {
  isVisible: boolean;
  total: number;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <p className="text-xs text-muted-foreground">
        {t('import.moreErrors', { count: total - ERROR_LIST_LIMIT })}
      </p>
    );
  } else {
    return null;
  }
};
