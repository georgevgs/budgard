import { useTranslation } from 'react-i18next';
import type { ActivityKind } from '@/pages/activity/hooks/useActivityFeed';

type ActivityKindFilterProps = {
  kind: ActivityKind;
  onKindChange: (kind: ActivityKind) => void;
};

const KINDS: ActivityKind[] = ['all', 'expense', 'income'];

// All, spent or received, on the page above the feed. The one filter people
// reach for every visit, so it is not behind the filter button with the rare
// ones. A group of pressed buttons rather than tabs: it narrows one list, it
// does not switch between panels.
const ActivityKindFilter = ({
  kind,
  onKindChange,
}: ActivityKindFilterProps) => {
  const { t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t('activity.kindLabel')}
      className="segmented mt-5 grid w-full grid-cols-3"
    >
      {KINDS.map((value) => (
        <button
          key={value}
          type="button"
          onClick={() => onKindChange(value)}
          aria-pressed={kind === value}
          data-active={kind === value}
          className="segmented-item cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t(`activity.filters.${value}`)}
        </button>
      ))}
    </div>
  );
};

export default ActivityKindFilter;
