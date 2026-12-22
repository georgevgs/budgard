import { useTranslation } from 'react-i18next';
import type { AllowancePeriod } from '@/types/BudgetPlan';

type PeriodToggleProps = {
  label: string;
  value: AllowancePeriod;
  onChange: (value: AllowancePeriod) => void;
};

const PERIODS: AllowancePeriod[] = ['weekly', 'monthly'];

const PeriodToggle = ({ label, value, onChange }: PeriodToggleProps) => {
  const { t } = useTranslation();

  return (
    <div role="group" aria-label={label} className="segmented">
      {PERIODS.map((period) => (
        <button
          key={period}
          type="button"
          onClick={() => onChange(period)}
          aria-pressed={value === period}
          data-active={value === period}
          className="segmented-item cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t(`fullPlan.period.${period}`)}
        </button>
      ))}
    </div>
  );
};

export default PeriodToggle;
