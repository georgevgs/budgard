import { useState } from 'react';
import SlidersHorizontal from 'lucide-react/dist/esm/icons/sliders-horizontal';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import { Button } from '@/common/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';
import { buildPlanMonth, type PlanLedger } from '@/constants/budgetPlan';
import PlanActionRow from '@/pages/plan/components/PlanActionRow/PlanActionRow';
import { leftOrOver } from '@/pages/plan/utils/rowFacts';
import type { AllowancePeriod } from '@/types/BudgetPlan';

type PlanSettingsProps = {
  ledger: PlanLedger;
  now: Date;
};

const PlanSettings = ({ ledger, now }: PlanSettingsProps) => {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={t('fullPlan.settings.title')}
        onClick={() => setOpen(true)}
        className="tile flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SlidersHorizontal className="size-5" aria-hidden="true" />
      </button>
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent
          className="gap-0 p-0 sm:max-w-[480px]"
          onOpenChange={setOpen}
        >
          <SettingsSheet
            ledger={ledger}
            now={now}
            onClose={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PlanSettings;

const SettingsSheet = ({
  ledger,
  now,
  onClose,
}: PlanSettingsProps & { onClose: () => void }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { handlePlanUpdate } = usePlanOps();
  const schedules = [
    ...ledger.recurringExpenses,
    ...ledger.recurringIncomes,
  ].filter((item) => item.active);
  // Plan stays mounted behind the next screen, and its open sheet would too.
  const leaveFor = (path: string) => {
    onClose();
    void navigate(path, { viewTransition: true });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex justify-center pt-3 pb-2 sm:hidden" data-drag-handle>
        <div className="h-1.5 w-12 rounded-full bg-muted-foreground/20" />
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6">
        <DialogHeader className="pt-2 sm:pr-10" data-draggable-area>
          <DialogTitle className="text-xl">
            {t('fullPlan.settings.title')}
          </DialogTitle>
          <DialogDescription>{t('fullPlan.settings.period')}</DialogDescription>
        </DialogHeader>
        <PeriodChoice
          ledger={ledger}
          now={now}
          onChange={(period) =>
            void handlePlanUpdate({ allowance_period: period }).catch(
              () => undefined,
            )
          }
        />
        <div className="-mx-4 divide-y divide-border/40">
          <PlanActionRow
            title={t('fullPlan.settings.review')}
            description={t('fullPlan.settings.reviewNote')}
            emoji="📊"
            isDisabled={false}
            onSelect={() => leaveFor('/plan/review')}
          />
          <PlanActionRow
            title={t('fullPlan.payday.title')}
            description={t('fullPlan.settings.payday')}
            emoji="💶"
            isDisabled={false}
            onSelect={() => leaveFor('/plan/payday')}
          />
          <PlanActionRow
            title={t('fullPlan.settings.recurring')}
            description={t('plan.recurring.description', {
              count: schedules.length,
            })}
            emoji="🗓️"
            isDisabled={false}
            onSelect={() => leaveFor('/recurring')}
          />
          <PlanActionRow
            title={t('fullPlan.simple.title')}
            description={t('fullPlan.simple.description')}
            emoji="🧾"
            isDisabled={false}
            onSelect={() =>
              void handlePlanUpdate({ is_enabled: false }).catch(
                () => undefined,
              )
            }
          />
        </div>
      </div>
      <div className="shrink-0 border-t border-border/50 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6">
        <Button
          type="button"
          variant="secondary"
          onClick={onClose}
          className="h-auto min-h-12 w-full rounded-[1.5rem] py-2 whitespace-normal"
        >
          {t('common.close')}
        </Button>
      </div>
    </div>
  );
};

const PERIODS: readonly AllowancePeriod[] = ['weekly', 'monthly'];

// Each choice shows the figure Today would lead with, so picking one is not a
// guess.
const PeriodChoice = ({
  ledger,
  now,
  onChange,
}: PlanSettingsProps & { onChange: (period: AllowancePeriod) => void }) => {
  const { t } = useTranslation();
  const format = usePlanFormat(ledger.plan.currency);

  return (
    <div
      role="group"
      aria-label={t('fullPlan.settings.period')}
      className="segmented flex w-full flex-wrap"
    >
      {PERIODS.map((period) => (
        <button
          key={period}
          type="button"
          aria-pressed={period === ledger.plan.allowance_period}
          data-active={period === ledger.plan.allowance_period}
          onClick={() => onChange(period)}
          className="segmented-item min-h-14 flex-[1_1_7rem] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block">{t(`fullPlan.period.${period}`)}</span>
          <span className="block text-[0.8125rem] font-normal tabular-nums">
            {leftOrOver(leftFor(period, ledger, now), format, t)}
          </span>
        </button>
      ))}
    </div>
  );
};

const leftFor = (
  period: AllowancePeriod,
  ledger: PlanLedger,
  now: Date,
): number =>
  buildPlanMonth(
    { ...ledger, plan: { ...ledger.plan, allowance_period: period } },
    now,
  ).allowance.left;
