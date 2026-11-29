import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/ui/select';

type YearPillProps = {
  selectedYear: number;
  availableYears: number[];
  onYearChange: (year: number) => void;
};

// The year the whole screen is about, in the header's trailing slot. It used
// to sit halfway down beside the chart, which made it look like the chart's
// control rather than the screen's — every figure on Trends moves when this
// changes, so it belongs where the screen names itself.
export const YearPill = ({
  selectedYear,
  availableYears,
  onYearChange,
}: YearPillProps) => {
  const { t } = useTranslation();

  return (
    <Select
      value={selectedYear.toString()}
      onValueChange={(value) => onYearChange(Number.parseInt(value, 10))}
    >
      <SelectTrigger
        className="glass-button h-11 w-auto gap-1.5 rounded-full border-0 pl-4.5 pr-3.5 text-[0.9375rem] font-semibold"
        aria-label={t('analytics.selectYear')}
      >
        <SelectValue placeholder={t('analytics.selectYear')} />
      </SelectTrigger>
      <SelectContent>
        {availableYears.map((year) => (
          <SelectItem key={year} value={year.toString()}>
            {year}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
