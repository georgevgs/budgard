import { useMemo } from 'react';
import { cn } from '@/constants/utils';
import {
  linearScale,
  niceMax,
  niceTicks,
  bandScale,
} from '@/common/components/charts/chartScales';
import {
  XAxis,
  YAxis,
  ReferenceLine,
} from '@/common/components/charts/ChartAxes';
import { renderSeries } from '@/common/components/charts/ChartSeries';
import { ChartLegend } from '@/common/components/charts/ChartLegend';
import { ChartHoverCard } from '@/common/components/charts/ChartHoverCard';
import { useChartSize } from '@/common/components/charts/hooks/useChartSize';
import { useChartInteraction } from '@/common/components/charts/hooks/useChartInteraction';
import {
  buildPlot,
  seriesExtent,
} from '@/common/components/charts/chartLayout';
import type { CartesianChartProps } from '@/common/components/charts/chartTypes';

const DEFAULT_HEIGHT = 260;

// Every chart in the app. Hand-rolled rather than pulled from a library so the
// marks answer to the design tokens, the interaction is the same everywhere, and
// the whole thing costs a few kB instead of ~94.
export const CartesianChart = (props: CartesianChartProps) => {
  const { ref, width } = useChartSize();
  const height = props.height ?? DEFAULT_HEIGHT;

  const layout = useMemo(
    () => buildLayout(props, width, height),
    [props, width, height],
  );

  const interaction = useChartInteraction({
    count: props.data.length,
    plot: layout.plot,
    onPointClick: props.onPointClick,
  });

  return (
    <div className={cn('relative w-full', props.className)} ref={ref}>
      <ChartCanvas
        props={props}
        layout={layout}
        interaction={interaction}
        width={width}
        height={height}
      />
      <ChartHoverCard
        activeIndex={interaction.activeIndex}
        data={props.data}
        x={activeX(props, layout, interaction.activeIndex)}
        containerWidth={width}
        render={props.renderTooltip}
      />
      <ChartLegend series={props.series} reference={props.reference} />
    </div>
  );
};

type Layout = ReturnType<typeof buildLayout>;
type Interaction = ReturnType<typeof useChartInteraction>;

const buildLayout = (
  props: CartesianChartProps,
  width: number,
  height: number,
) => {
  const extent = seriesExtent(
    props.data,
    props.series,
    props.shouldAllowNegative,
  );
  const top = props.yMax ?? niceMax(extent.max);
  const plot = buildPlot(width, height, props.formatY, top);
  const y = linearScale(extent.min, top, plot.top + plot.height, plot.top);

  return { plot, y, ticks: niceTicks(top), min: extent.min };
};

const ChartCanvas = ({
  props,
  layout,
  interaction,
  width,
  height,
}: {
  props: CartesianChartProps;
  layout: Layout;
  interaction: Interaction;
  width: number;
  height: number;
}) => {
  // Nothing can be positioned before the container has been measured. One
  // empty frame is better than a chart drawn at the wrong width and snapping.
  if (width === 0) {
    return <div style={{ height }} />;
  }

  const barCount = props.series.filter(
    (series) => series.kind === 'bar',
  ).length;
  const context = {
    data: props.data,
    plot: layout.plot,
    y: layout.y,
    activeIndex: interaction.activeIndex,
    barCount,
    highlight: props.highlight,
  };

  return (
    <svg
      width={width}
      height={height}
      role="img"
      aria-label={props.ariaLabel}
      className="overflow-visible"
    >
      <YAxis
        ticks={layout.ticks}
        y={layout.y}
        plot={layout.plot}
        format={props.formatY ?? String}
      />
      <XAxis data={props.data} xKey={props.xKey} plot={layout.plot} />
      {props.series.map(
        (series, index) =>
          renderSeries(series, barIndexOf(props, series.key), {
            ...context,
            barCount,
          }) ?? index,
      )}
      {renderReference(props, layout)}
      <HighlightBubble props={props} layout={layout} />
      <rect
        x={layout.plot.left}
        y={layout.plot.top}
        width={layout.plot.width}
        height={layout.plot.height}
        fill="transparent"
        tabIndex={0}
        role="application"
        aria-label={props.ariaLabel}
        className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onPointerMove={interaction.handlePointerMove}
        onPointerLeave={interaction.handlePointerLeave}
        // Click is emitted after a tap, but cancelled when the same touch turns
        // into a page scroll. Pointer-down opened drill-down before that choice.
        onClick={interaction.handleClick}
        onKeyDown={interaction.handleKeyDown}
      />
    </svg>
  );
};

// Bars are laid out by their position among the bar series only, so a chart
// mixing two bars and a line does not leave a gap where the line "would" sit.
const barIndexOf = (props: CartesianChartProps, key: string): number => {
  return props.series
    .filter((series) => series.kind === 'bar')
    .findIndex((series) => series.key === key);
};

const BUBBLE_HEIGHT = 24;
// Roughly the advance of one 12px semibold figure, plus the pill's padding.
const BUBBLE_CHAR_WIDTH = 7;
const BUBBLE_PADDING = 18;

// The highlighted column's value, in an ink pill sitting 8px above the bar.
// Hidden from assistive tech: the chart's own label carries the same figure.
const HighlightBubble = ({
  props,
  layout,
}: {
  props: CartesianChartProps;
  layout: Layout;
}) => {
  const bar = props.series.find((series) => 'bar' === series.kind);

  if (undefined !== props.highlight && undefined !== bar) {
    const value = Number(props.data[props.highlight.index][bar.key]);
    const width =
      props.highlight.label.length * BUBBLE_CHAR_WIDTH + BUBBLE_PADDING;
    const x = bandScale(props.data.length, layout.plot).at(
      props.highlight.index,
    );
    const top = layout.y.to(value) - BUBBLE_HEIGHT - 8;

    return (
      <g aria-hidden="true">
        <rect
          x={x - width / 2}
          y={top}
          width={width}
          height={BUBBLE_HEIGHT}
          rx={BUBBLE_HEIGHT / 2}
          fill="hsl(var(--foreground))"
        />
        <text
          x={x}
          y={top + BUBBLE_HEIGHT / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill="hsl(var(--background))"
          fontSize={12}
          fontWeight={650}
        >
          {props.highlight.label}
        </text>
      </g>
    );
  } else {
    return null;
  }
};

const renderReference = (props: CartesianChartProps, layout: Layout) => {
  if (!props.reference) {
    return null;
  }

  return (
    <ReferenceLine marker={props.reference} y={layout.y} plot={layout.plot} />
  );
};

const activeX = (
  props: CartesianChartProps,
  layout: Layout,
  activeIndex: number | null,
): number => {
  if (activeIndex === null) {
    return 0;
  }

  return bandScale(props.data.length, layout.plot).at(activeIndex);
};
