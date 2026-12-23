import type {
  ReferenceMarker,
  Series,
} from '@/common/components/charts/chartTypes';
import { referenceColor } from '@/common/components/charts/referenceColor';

type ChartLegendProps = {
  series: Series[];
  reference: ReferenceMarker | undefined;
};

// Only shown when there is more than one mark to tell apart, a single-series
// chart with a legend is a label pretending to be a key. The reference line is
// named here and never inside the plot, where a tall bar would run through it.
export const ChartLegend = ({ series, reference }: ChartLegendProps) => {
  const referenceLabel = resolveReferenceLabelOrNull(reference);

  if (1 < series.length || null !== referenceLabel) {
    return (
      <ul className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        {series.map((item) => (
          <li key={item.key} className={LEGEND_ITEM}>
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: `hsl(var(${item.color}))` }}
            />
            {item.label}
          </li>
        ))}
        <ReferenceItem
          label={referenceLabel}
          color={referenceColor(reference)}
        />
      </ul>
    );
  } else {
    return null;
  }
};

const LEGEND_ITEM = 'flex items-center gap-1.5 text-xs text-muted-foreground';

const resolveReferenceLabelOrNull = (
  reference: ReferenceMarker | undefined,
): string | null => {
  if (undefined !== reference && undefined !== reference.label) {
    return reference.label;
  } else {
    return null;
  }
};

const ReferenceItem = ({
  label,
  color,
}: {
  label: string | null;
  color: string;
}) => {
  if (null !== label) {
    return (
      <li className={LEGEND_ITEM}>
        <span
          aria-hidden="true"
          className="w-3.5 shrink-0 border-t-[1.5px] border-dashed"
          style={{ borderColor: color }}
        />
        {label}
      </li>
    );
  } else {
    return null;
  }
};
