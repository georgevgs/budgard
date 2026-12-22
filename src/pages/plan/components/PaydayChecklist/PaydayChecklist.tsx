import { format as formatDate } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useIncomeOps } from '@/common/hooks/dataOps/useIncomeOps';
import { usePlanOps } from '@/common/hooks/dataOps/usePlanOps';
import type { ActivePlan } from '@/common/hooks/usePlanMonth';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import { Button } from '@/common/ui/button';
import type { AllocationMonth, PlanIncome } from '@/constants/budgetPlan';
import { parseIsoDate } from '@/constants/dates';
import PaydayRow from '@/pages/plan/components/PaydayRow/PaydayRow';
import { usePlanFormat } from '@/common/hooks/usePlanFormat';
import { incomeWrite } from '@/pages/plan/utils/incomeWrite';
import {
  amountOf,
  groupBySource,
  isFunded,
  listTransfers,
} from '@/pages/plan/utils/payday';

type PaydayChecklistProps = { active: ActivePlan };

const PaydayChecklist = ({ active }: PaydayChecklistProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const { ledger, month } = active;
  const format = usePlanFormat(ledger.plan.currency);
  const { handleFund, handleUnfund } = usePlanOps();
  const { handleIncomeSubmit } = useIncomeOps();
  const waiting = listTransfers(month).filter(
    (item) => false === isFunded(item),
  );
  const toMove = waiting.reduce((total, item) => total + item.planned, 0);

  const draftOf = (item: AllocationMonth) => ({
    allocation_id: item.allocation.id,
    month: month.month,
    amount_minor: item.planned,
  });
  // Failures already carry their own message and retry.
  const toggleTransfer = (item: AllocationMonth) => {
    if (isFunded(item)) {
      void handleUnfund(draftOf(item)).catch(() => undefined);
    } else {
      void handleFund([draftOf(item)]).catch(() => undefined);
    }
  };
  const toggleIncome = (income: PlanIncome) => {
    const write = incomeWrite(income, ledger.recurringIncomes);
    void handleIncomeSubmit(write.fields, write.incomeId).catch(
      () => undefined,
    );
  };

  return (
    <div className="mt-6 space-y-8">
      <div aria-live="polite">
        <p className="text-sm font-semibold text-muted-foreground">
          {t('fullPlan.payday.toMove')}
        </p>
        <p className="mt-1 type-figure-xl text-[length:min(2.75rem,12vw)] whitespace-nowrap">
          {format(toMove)}
        </p>
      </div>
      <section>
        <h2 className="type-heading">{t('fullPlan.payday.income')}</h2>
        <ul className="surface-card-flush mt-3.5 divide-y divide-border/40">
          {month.incomes.map((income) => (
            <PaydayRow
              key={income.key}
              title={income.description}
              description={t(`fullPlan.income.${stateOf(income)}`, {
                date: formatDate(parseIsoDate(income.date), 'd LLL', {
                  locale: dateLocale,
                }),
              })}
              amount={format(income.amount)}
              isDone={income.isReceived}
              isLocked={null === income.scheduleId}
              onToggle={() => toggleIncome(income)}
            />
          ))}
          <AddIncome isVisible={0 === month.incomes.length} />
        </ul>
      </section>
      {groupBySource(month, ledger.sources).map((group) => (
        <section key={sourceKey(group.source)}>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 className="min-w-0 flex-[1_1_9rem] type-heading">
              {sourceName(group.source, t('fullPlan.payday.noSource'))}
            </h2>
            <span className="ml-auto shrink-0 text-sm tabular-nums text-muted-foreground">
              {format(group.total)}
            </span>
          </div>
          <ul className="surface-card-flush mt-3.5 divide-y divide-border/40">
            {group.items.map((item) => (
              <PaydayRow
                key={item.allocation.id}
                title={item.allocation.name}
                description={t(`fullPlan.kinds.${item.allocation.kind}`)}
                amount={format(amountOf(item))}
                isDone={isFunded(item)}
                isLocked={false}
                onToggle={() => toggleTransfer(item)}
              />
            ))}
          </ul>
        </section>
      ))}
      <ConfirmAll
        isVisible={0 < waiting.length}
        onConfirm={() =>
          void handleFund(waiting.map(draftOf)).catch(() => undefined)
        }
      />
    </div>
  );
};

export default PaydayChecklist;

const stateOf = (income: PlanIncome): 'receivedOn' | 'expectedOn' => {
  if (income.isReceived) {
    return 'receivedOn';
  } else {
    return 'expectedOn';
  }
};

type Source = { id: string; name: string } | null;

const sourceKey = (source: Source): string => {
  if (null === source) {
    return 'none';
  } else {
    return source.id;
  }
};

const sourceName = (source: Source, fallback: string): string => {
  if (null === source) {
    return fallback;
  } else {
    return source.name;
  }
};

const AddIncome = ({ isVisible }: { isVisible: boolean }) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <li>
        <Link
          to="/recurring?mode=income"
          viewTransition
          className="flex min-h-16 items-center px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {t('fullPlan.payday.addIncome')}
        </Link>
      </li>
    );
  } else {
    return null;
  }
};

const ConfirmAll = ({
  isVisible,
  onConfirm,
}: {
  isVisible: boolean;
  onConfirm: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <Button
        type="button"
        onClick={onConfirm}
        className="h-auto min-h-12 w-full rounded-[1.5rem] text-base font-[650] whitespace-normal"
      >
        {t('fullPlan.payday.confirmAll')}
      </Button>
    );
  } else {
    return null;
  }
};
