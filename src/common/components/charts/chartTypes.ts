import type { ReactNode } from 'react';

// Every chart in the app is described by this shape. Colours are named by the
// design token they come from — `'--primary'`, never a hue — so a repalette
// moves the charts with the rest of the UI (see src/design/tokens.ts).
type TokenName = string;

export type ChartPoint = Record<string, string | number | null | undefined>;

type SeriesKind = 'line' | 'bar';

export type Series = {
  kind: SeriesKind;
  // Key into each ChartPoint holding this series' value.
  key: string;
  // Legend and screen-reader name.
  label: string;
  color: TokenName;
};

export type ReferenceMarker = {
  value: number;
  // Named in the legend, not on the line.
  label?: string;
  color?: TokenName;
};

// One column picked out of a bar chart: drawn in its own colour, with its
// value in an ink bubble above it. The selected month on Trends.
export type ChartHighlight = {
  index: number;
  color: TokenName;
  label: string;
};

export type CartesianChartProps = {
  data: ChartPoint[];
  // Key into each ChartPoint holding its x-axis label.
  xKey: string;
  series: Series[];
  height?: number;
  // Forces the top of the y axis. Without it the axis fits the data.
  yMax?: number;
  // Allows the y axis to run below zero, for a net figure that can be negative.
  shouldAllowNegative?: boolean;
  formatY?: (value: number) => string;
  reference?: ReferenceMarker;
  highlight?: ChartHighlight;
  renderTooltip?: (point: ChartPoint, index: number) => ReactNode;
  onPointClick?: (index: number) => void;
  // Sentence describing the chart for anyone who cannot see it. Required —
  // an unlabelled chart is invisible to a screen reader, not merely awkward.
  ariaLabel: string;
  className?: string;
};
