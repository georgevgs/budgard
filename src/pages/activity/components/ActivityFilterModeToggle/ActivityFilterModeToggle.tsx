import { useTranslation } from 'react-i18next';
import type { FilterMode } from '@/pages/activity/hooks/useActivityFeed';

type ActivityFilterModeToggleProps = {
  isVisible: boolean;
  mode: FilterMode;
  label: string;
  onModeChange: (mode: FilterMode) => void;
};

const MODES: FilterMode[] = ['include', 'exclude'];

// Shown under a select once a value is picked: keep only that value, or leave
// it out. The label says which filter the pair controls.
const ActivityFilterModeToggle = ({
  isVisible,
  mode,
  label,
  onModeChange,
}: ActivityFilterModeToggleProps) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div
        role="group"
        aria-label={label}
        className="segmented mt-2 grid w-full grid-cols-2"
      >
        {MODES.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onModeChange(value)}
            aria-pressed={mode === value}
            data-active={mode === value}
            className="segmented-item cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t(`activity.filterMode.${value}`)}
          </button>
        ))}
      </div>
    );
  } else {
    return null;
  }
};

export default ActivityFilterModeToggle;
