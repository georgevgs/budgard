import { useState } from 'react';
import { format as formatDate } from 'date-fns';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import { useTranslation } from 'react-i18next';
import ProgressTrack from '@/common/components/common/ProgressTrack/ProgressTrack';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { usePlanFormat, type PlanFormat } from '@/common/hooks/usePlanFormat';
import { Button } from '@/common/ui/button';
import { carriesOver } from '@/constants/budgetPlan';
import { parseIsoDate } from '@/constants/dates';
import {
  reportOfMonth,
  reportOfSnapshot,
  type PlanReport,
  type PlanReportRow,
} from '@/constants/planReport';
import type { TranslateFunction } from '@/constants/translate';
import { usePlanPdf } from '@/pages/analytics/hooks/usePlanPdf';

type PlanReportCardProps = { active: ActivePlan };

const PlanReportCard = ({ active }: PlanReportCardProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const format = usePlanFormat(active.ledger.plan.currency);
  const reports = listReports(active);
  const [selectedMonth, setSelectedMonth] = useState(active.month.month);
  const index = Math.max(
    reports.findIndex((report) => selectedMonth === report.month),
    0,
  );
  const report = reports[index];
  const title = formatDate(parseIsoDate(report.month), 'LLLL yyyy', {
    locale: dateLocale,
  });
  const { isExporting, exportPdf } = usePlanPdf(format);

  return (
    <section
      aria-labelledby="plan-report-title"
      className="surface-card mt-8 p-5"
    >
      <h2 id="plan-report-title" className="type-heading">
        {t('fullPlan.report.title')}
      </h2>
      <div className="mt-3 flex items-center justify-between gap-2">
        <StepButton
          label={t('fullPlan.report.previous')}
          isDisabled={reports.length - 1 === index}
          onStep={() => setSelectedMonth(reports[index + 1].month)}
        >
          <ChevronLeft className="size-5" />
        </StepButton>
        <p className="min-w-0 text-center text-sm font-semibold capitalize">
          {title}
        </p>
        <StepButton
          label={t('fullPlan.report.next')}
          isDisabled={0 === index}
          onStep={() => setSelectedMonth(reports[index - 1].month)}
        >
          <ChevronRight className="size-5" />
        </StepButton>
      </div>
      <p className="mt-4 type-figure-lg whitespace-nowrap">
        {format(report.actual)}
      </p>
      <p className="text-sm text-muted-foreground">
        {t('fullPlan.report.ofPlanned', { planned: format(report.planned) })}
      </p>
      <ul className="mt-5 space-y-4">
        {report.rows.map((row) => (
          <ReportRow key={row.id} row={row} format={format} />
        ))}
        <ReportRow row={toSpendRow(report, t)} format={format} />
        {report.limits.map((row) => (
          <LimitRow key={row.id} row={row} format={format} />
        ))}
      </ul>
      <Button
        type="button"
        variant="secondary"
        disabled={isExporting}
        onClick={() => void exportPdf(report, title)}
        className="mt-5 h-auto min-h-12 w-full rounded-[1.5rem] whitespace-normal"
      >
        {t('fullPlan.report.export')}
      </Button>
    </section>
  );
};

export default PlanReportCard;

// Newest first. The open month is live, closed months read their snapshot.
const listReports = (active: ActivePlan): PlanReport[] => [
  reportOfMonth(active.month),
  ...[...active.ledger.snapshots]
    .filter((snapshot) => snapshot.month < active.month.month)
    .sort((left, right) => right.month.localeCompare(left.month))
    .map(reportOfSnapshot),
];

const StepButton = ({
  label,
  isDisabled,
  onStep,
  children,
}: {
  label: string;
  isDisabled: boolean;
  onStep: () => void;
  children: React.ReactNode;
}) => {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      disabled={isDisabled}
      onClick={onStep}
      className="size-11 shrink-0"
    >
      {children}
    </Button>
  );
};

const ReportRow = ({
  row,
  format,
}: {
  row: PlanReportRow;
  format: PlanFormat;
}) => {
  const { t } = useTranslation();

  return (
    <li>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="min-w-0 flex-[1_1_6rem] text-sm font-semibold">
          {row.name}
        </span>
        <span className="ml-auto shrink-0 text-sm tabular-nums">
          {t('fullPlan.report.of', {
            actual: format(row.actual),
            planned: format(row.planned),
          })}
        </span>
      </div>
      <div className="mt-2">
        <ProgressTrack
          share={row.actual / Math.max(row.planned, 1)}
          fillClassName="bg-foreground"
        />
      </div>
      <BalanceNote
        isVisible={carriesOver(row.kind)}
        text={t('fullPlan.report.balance', { amount: format(row.balance) })}
      />
    </li>
  );
};

const BalanceNote = ({
  isVisible,
  text,
}: {
  isVisible: boolean;
  text: string;
}) => {
  if (isVisible) {
    return <p className="mt-1.5 text-xs text-muted-foreground">{text}</p>;
  } else {
    return null;
  }
};

const toSpendRow = (
  report: PlanReport,
  t: TranslateFunction,
): PlanReportRow => ({
  ...report.toSpend,
  id: 'toSpend',
  name: t('fullPlan.sum.toSpend'),
  kind: 'flexible',
  balance: 0,
});

// A part of what was spent, so it takes no bar of its own.
const LimitRow = ({
  row,
  format,
}: {
  row: PlanReportRow;
  format: PlanFormat;
}) => {
  const { t } = useTranslation();

  return (
    <li className="flex flex-wrap items-baseline gap-x-3 pl-4 text-sm text-muted-foreground">
      <span className="min-w-0 flex-[1_1_6rem]">{row.name}</span>
      <span className="ml-auto shrink-0 tabular-nums">
        {t('fullPlan.report.of', {
          actual: format(row.actual),
          planned: format(row.planned),
        })}
      </span>
    </li>
  );
};
