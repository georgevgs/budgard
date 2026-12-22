import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/common/hooks/useToast';
import { captureException } from '@/config/sentry';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import { downloadBlob } from '@/constants/download';
import type { PlanReport } from '@/constants/planReport';

// The drawing code loads on the first export, most visits never need it.
export const usePlanPdf = (format: PlanFormat) => {
  const { t } = useTranslation();
  const [isExporting, setExporting] = useState(false);

  const exportPdf = async (report: PlanReport, title: string) => {
    setExporting(true);
    try {
      const { renderPlanPdf } = await import('@/pages/analytics/utils/planPdf');
      const pdf = await renderPlanPdf({ report, title, format, t });
      downloadBlob(`budgard-${report.month.slice(0, 7)}.pdf`, pdf);
    } catch (error) {
      captureException(error, { tags: { context: 'exportPlanPdf' } });
      toast({
        variant: 'destructive',
        title: t('fullPlan.report.exportFailed'),
      });
    }
    setExporting(false);
  };

  return { isExporting, exportPdf };
};
