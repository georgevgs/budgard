import {
  type Plot,
  type Scale,
  bandScale,
  linePath,
} from '@/common/components/charts/chartScales';
import type {
  ChartHighlight,
  ChartPoint,
  Series,
} from '@/common/components/charts/chartTypes';

type Context = {
  data: ChartPoint[];
  plot: Plot;
  y: Scale;
  activeIndex: number | null;
  // How many bar series share each column, so a bar knows how wide its own
  // slot is. A series cannot work this out from itself.
  barCount: number;
  highlight: ChartHighlight | undefined;
};

// One series → the SVG that draws it. Split out of CartesianChart so the chart
// stays a layout component and each mark type is readable on its own.
export const renderSeries = (
  series: Series,
  index: number,
  context: Context,
) => {
  if (series.kind === 'bar') {
    return renderBars(series, index, context);
  }

  return renderCurve(series, context);
};

const stroke = (color: string) => `hsl(var(${color}))`;

const valuesOf = (data: ChartPoint[], key: string): (number | null)[] =>
  data.map((point) => {
    const value = point[key];
    if (typeof value !== 'number' || Number.isNaN(value)) {
      return null;
    }

    return value;
  });

// A series with gaps is drawn as separate runs rather than one path, so a
// missing month leaves a break instead of a straight line implying data.
const runsOf = (
  values: (number | null)[],
  xAt: (index: number) => number,
  y: Scale,
): [number, number][][] => {
  const runs: [number, number][][] = [];
  let current: [number, number][] = [];

  values.forEach((value, index) => {
    if (value === null) {
      if (current.length > 0) {
        runs.push(current);
      }
      current = [];

      return;
    }
    current.push([xAt(index), y.to(value)]);
  });
  if (current.length > 0) {
    runs.push(current);
  }

  return runs;
};

const renderCurve = (series: Series, context: Context) => {
  const { data, plot, y, activeIndex } = context;
  const scale = bandScale(data.length, plot);
  const xAt = (index: number) => scale.at(index);
  const values = valuesOf(data, series.key);
  const runs = runsOf(values, xAt, y);
  const color = stroke(series.color);

  return (
    <g key={series.key}>
      {runs.map((run, runIndex) => (
        <path
          key={`line-${runIndex}`}
          d={linePath(run)}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {runs
        .filter((run) => 1 === run.length)
        .map(([[x, y]]) => (
          <circle key={`lone-${x}`} cx={x} cy={y} r={4} fill={color} />
        ))}
      {renderActiveDot(values, activeIndex, xAt, y, color)}
    </g>
  );
};

// Only the hovered point gets a dot. A dot on every point turns a twelve-month
// line into a dotted mess, and the value is already on the axis and tooltip.
const renderActiveDot = (
  values: (number | null)[],
  activeIndex: number | null,
  xAt: (index: number) => number,
  y: Scale,
  color: string,
) => {
  if (activeIndex === null) {
    return null;
  }
  const value = values[activeIndex];
  if (value === null || value === undefined) {
    return null;
  }

  return (
    <circle
      cx={xAt(activeIndex)}
      cy={y.to(value)}
      r={4.5}
      fill={color}
      stroke="hsl(var(--card))"
      strokeWidth={2}
    />
  );
};

const BAR_GAP = 0.16;

const renderBars = (series: Series, seriesIndex: number, context: Context) => {
  const { data, plot, y, activeIndex } = context;
  const scale = bandScale(data.length, plot);
  const barCount = Math.max(context.barCount, 1);
  const groupWidth = Math.min(
    scale.band * (1 - BAR_GAP),
    MAX_BAR_WIDTH * barCount,
  );
  const slot = groupWidth / barCount;
  const zero = y.to(0);
  const color = stroke(series.color);

  return (
    <g key={series.key}>
      {data.map((point, index) => {
        const value = point[series.key];
        if (typeof value !== 'number' || value === 0) {
          return null;
        }
        const top = y.to(value);
        const centre = scale.at(index);
        const x = centre - groupWidth / 2 + seriesIndex * slot;

        return (
          <rect
            key={`${series.key}-${index}`}
            x={x}
            y={Math.min(top, zero)}
            width={Math.max(slot - 1, 1)}
            height={Math.max(Math.abs(zero - top), 1)}
            rx={Math.min(10, slot / 3)}
            fill={barFill(context.highlight, index, color)}
            opacity={barOpacity(activeIndex, index)}
          />
        );
      })}
    </g>
  );
};

const barFill = (
  highlight: ChartHighlight | undefined,
  index: number,
  color: string,
): string => {
  if (undefined !== highlight && highlight.index === index) {
    return stroke(highlight.color);
  } else {
    return color;
  }
};

// A month with a sparse year around it stays a slim column instead of
// stretching into a block across the whole plot.
const MAX_BAR_WIDTH = 28;

// Hovering one column dims the rest, which reads faster than a cursor line
// when the marks are solid blocks rather than a thin curve.
const barOpacity = (activeIndex: number | null, index: number): number => {
  if (activeIndex === null || activeIndex === index) {
    return 1;
  }

  return 0.45;
};
