import { carriesOver } from '@/constants/budgetPlan';
import type { PlanReport, PlanReportRow } from '@/constants/planReport';
import type { TranslateFunction } from '@/constants/translate';
import { buildPdf, type PdfPage } from '@/pages/analytics/utils/pdfDocument';

type PlanPdfInput = {
  report: PlanReport;
  title: string;
  format: (minor: number) => string;
  t: TranslateFunction;
};

export type PdfLine = {
  cells: [string, string, string, string];
  isStrong: boolean;
};

// A4 at 150 dots per inch.
const PAGE = { width: 1240, height: 1754, margin: 110 };
const ROW_HEIGHT = 62;
const TABLE_TOP = 330;
const ROWS_PER_PAGE = 20;
const COLUMNS = [PAGE.margin, 780, 960, PAGE.width - PAGE.margin];
const NAME_WIDTH = 470;
const INK = '#111111';
const GREY = '#6b6b6b';
const RULE = '#dddddd';
const FONT = 'system-ui, -apple-system, sans-serif';

export const renderPlanPdf = async (input: PlanPdfInput): Promise<Blob> => {
  const pages = paginate(tableLines(input), ROWS_PER_PAGE);

  return buildPdf(
    await Promise.all(pages.map((lines) => drawPage(input, lines))),
  );
};

// The same report rows Trends shows, so the file cannot disagree with it.
export const tableLines = ({ report, format, t }: PlanPdfInput): PdfLine[] => [
  ...report.rows.map((row) => lineOf(row.name, row, format)),
  {
    cells: [
      t('fullPlan.sum.toSpend'),
      format(report.toSpend.planned),
      format(report.toSpend.actual),
      '',
    ],
    isStrong: false,
  },
  ...report.limits.map((row) =>
    lineOf(t('fullPlan.report.limit', { name: row.name }), row, format),
  ),
  {
    cells: [
      t('fullPlan.report.total'),
      format(report.planned),
      format(report.actual),
      '',
    ],
    isStrong: true,
  },
];

const lineOf = (
  name: string,
  row: PlanReportRow,
  format: (minor: number) => string,
): PdfLine => ({
  cells: [
    name,
    format(row.planned),
    format(row.actual),
    balanceText(row, format),
  ],
  isStrong: false,
});

const balanceText = (
  row: PlanReportRow,
  format: (minor: number) => string,
): string => {
  if (carriesOver(row.kind)) {
    return format(row.balance);
  } else {
    return '';
  }
};

export const paginate = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, page) =>
    items.slice(page * size, (page + 1) * size),
  );

const drawPage = async (
  { report, title, format, t }: PlanPdfInput,
  lines: PdfLine[],
): Promise<PdfPage> => {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE.width;
  canvas.height = PAGE.height;
  const context = canvas.getContext('2d');
  if (null === context) {
    throw new Error('Canvas is not available');
  }

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, PAGE.width, PAGE.height);
  drawText(context, title, PAGE.margin, 150, `600 52px ${FONT}`, INK);
  drawText(
    context,
    `${t('fullPlan.report.income')}  ${format(report.income)}`,
    PAGE.margin,
    210,
    `400 28px ${FONT}`,
    GREY,
  );
  drawRow(
    context,
    [
      '',
      t('fullPlan.report.planned'),
      t('fullPlan.report.actual'),
      t('fullPlan.report.balanceColumn'),
    ],
    TABLE_TOP - ROW_HEIGHT,
    `400 24px ${FONT}`,
    GREY,
  );
  lines.forEach((line, index) => {
    drawRow(
      context,
      line.cells,
      TABLE_TOP + index * ROW_HEIGHT,
      `${weightOf(line)} 28px ${FONT}`,
      INK,
    );
  });

  return { ...PAGE, jpeg: await toJpeg(canvas) };
};

const weightOf = (line: PdfLine): number => {
  if (line.isStrong) {
    return 650;
  } else {
    return 400;
  }
};

const drawRow = (
  context: CanvasRenderingContext2D,
  cells: PdfLine['cells'],
  y: number,
  font: string,
  color: string,
): void => {
  const [name, ...figures] = cells;
  drawText(context, name, COLUMNS[0], y, font, color, NAME_WIDTH);
  context.textAlign = 'right';
  figures.forEach((figure, index) => {
    drawText(context, figure, COLUMNS[index + 1], y, font, color);
  });
  context.textAlign = 'left';
  context.fillStyle = RULE;
  context.fillRect(PAGE.margin, y + 20, PAGE.width - PAGE.margin * 2, 2);
};

const drawText = (
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  maxWidth: number = PAGE.width,
): void => {
  context.font = font;
  context.fillStyle = color;
  context.fillText(text, x, y, maxWidth);
};

const toJpeg = async (canvas: HTMLCanvasElement): Promise<Uint8Array> => {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.92);
  });
  if (null === blob) {
    throw new Error('The page could not be drawn');
  }

  return new Uint8Array(await blob.arrayBuffer());
};
