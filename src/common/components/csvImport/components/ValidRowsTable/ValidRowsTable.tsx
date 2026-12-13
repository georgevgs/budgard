import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/constants/utils';
import type { ParsedExpenseRow } from '@/common/components/csvImport/utils/csvTypes';

type ValidRowsTableProps = {
  isVisible: boolean;
  rows: ParsedExpenseRow[];
  currency: string;
};

const ValidRowsTable = ({ isVisible, rows, currency }: ValidRowsTableProps) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="flex flex-col">
        <p className="text-sm font-medium mb-2">{t('import.preview')}</p>
        <div className="overflow-auto border rounded-md max-h-64">
          <table className="w-full text-sm">
            <thead className="bg-muted sticky top-0">
              <tr>
                <th className="px-2 py-1 text-left font-medium">
                  {t('expenses.date')}
                </th>
                <th className="px-2 py-1 text-left font-medium">
                  {t('expenses.description')}
                </th>
                <th className="px-2 py-1 text-left font-medium">
                  {t('expenses.category')}
                </th>
                <th className="px-2 py-1 text-right font-medium">
                  {t('expenses.amount')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, PREVIEW_ROW_LIMIT).map((row, index) => (
                <tr
                  key={`${row.date}-${row.description}-${index}`}
                  className="border-t"
                >
                  <td className="px-2 py-1">{row.date}</td>
                  <td className="px-2 py-1 truncate max-w-[150px]">
                    {row.description}
                  </td>
                  <td className="px-2 py-1 truncate max-w-[100px]">
                    {getCategoryLabel(row.categoryName)}
                  </td>
                  <td className="px-2 py-1 text-right">
                    {formatCurrency(row.amount, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <MoreRowsNote
            isVisible={PREVIEW_ROW_LIMIT < rows.length}
            total={rows.length}
          />
        </div>
      </div>
    );
  } else {
    return null;
  }
};

export default ValidRowsTable;

const PREVIEW_ROW_LIMIT = 50;

const getCategoryLabel = (categoryName: string): string => {
  if ('' === categoryName) {
    return '-';
  } else {
    return categoryName;
  }
};

const MoreRowsNote = ({
  isVisible,
  total,
}: {
  isVisible: boolean;
  total: number;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <p className="text-xs text-muted-foreground text-center py-2">
        {t('import.showingFirst', { shown: PREVIEW_ROW_LIMIT, total })}
      </p>
    );
  } else {
    return null;
  }
};
