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
import type { TranslateFunction } from '@/constants/translate';
import PaydayRow from '@/pages/plan/components/PaydayRow/PaydayRow';
import { usePlanFormat, type PlanFormat } from '@/common/hooks/usePlanFormat';
import { incomeWrite } from '@/pages/plan/utils/incomeWrite';
import {
  amountOf,
  groupTransfers,
  isFunded,
  listTransfers,
  staysInMain,
  type Transfer,
} from '@/pages/plan/utils/payday';

type PaydayChecklistProps = { active: ActivePlan };

const PaydayChecklist = ({ active }: PaydayChecklistProps) => {
  const { ledger, month } = active;
  const format = usePlanFormat(ledger.plan.currency);
  const { handleFund, handleUnfund } = usePlanOps();
  const { handleIncomeSubmit } = useIncomeOps();
  const transfers = groupTransfers(month, ledger.sources);
  const waiting = listTransfers(month).filter(
    (item) => false === isFunded(item),
  );

  // Failures already carry their own message and retry.
  const fund = (items: AllocationMonth[]) =>
    void handleFund(
      items.map((item) => ({
        allocation_id: item.allocation.id,
        month: month.month,
        amount_minor: item.planned,
      })),
    ).catch(() => undefined);
  const toggleTransfer = (transfer: Transfer) => {
    if (transfer.isDone) {
      void handleUnfund(
        month.month,
        transfer.items.map((item) => item.allocation.id),
      ).catch(() => undefined);
    } else {
      fund(transfer.items);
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
      <PaydayLead transfers={transfers} format={format} />
      <IncomeList
        incomes={month.incomes}
        format={format}
        onToggle={toggleIncome}
      />
      <TransferList
        transfers={transfers}
        format={format}
        onToggle={toggleTransfer}
      />
      <Stays amount={staysInMain(month)} format={format} />
      <PaydayAction
        isWaiting={0 < waiting.length}
        onConfirm={() => fund(waiting)}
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

const PaydayLead = ({
  transfers,
  format,
}: {
  transfers: Transfer[];
  format: PlanFormat;
}) => {
  const { t } = useTranslation();
  const waiting = transfers.filter((transfer) => false === transfer.isDone);
  const state = leadOf(transfers, waiting);

  return (
    <div aria-live="polite">
      <p className="text-sm font-semibold text-muted-foreground">
        {t(`fullPlan.payday.${state}`)}
      </p>
      <p className="mt-1 type-figure-xl text-[length:min(2.75rem,12vw)] whitespace-nowrap">
        {format(totalOf(state, transfers, waiting))}
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        {t(`fullPlan.payday.${state}Hint`)}
      </p>
    </div>
  );
};

type Lead = 'toMove' | 'moved' | 'nothing';

const leadOf = (transfers: Transfer[], waiting: Transfer[]): Lead => {
  if (0 < waiting.length) {
    return 'toMove';
  } else if (0 < transfers.length) {
    return 'moved';
  } else {
    return 'nothing';
  }
};

const totalOf = (
  state: Lead,
  transfers: Transfer[],
  waiting: Transfer[],
): number => {
  if ('toMove' === state) {
    return sumOf(waiting);
  } else {
    return sumOf(transfers);
  }
};

const sumOf = (transfers: Transfer[]): number =>
  transfers.reduce((total, transfer) => total + transfer.total, 0);

// An income logged by hand is already in, only a scheduled one is confirmed.
const IncomeList = ({
  incomes,
  format,
  onToggle,
}: {
  incomes: PlanIncome[];
  format: PlanFormat;
  onToggle: (income: PlanIncome) => void;
}) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const scheduled = incomes.filter((income) => null !== income.scheduleId);

  if (0 < scheduled.length || 0 === incomes.length) {
    return (
      <section>
        <h2 className="type-heading">{t('fullPlan.payday.income')}</h2>
        <ul className="surface-card-flush mt-3.5 divide-y divide-border/40">
          {scheduled.map((income) => (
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
              onToggle={() => onToggle(income)}
            />
          ))}
          <AddIncome isVisible={0 === incomes.length} />
        </ul>
      </section>
    );
  } else {
    return null;
  }
};

const TransferList = ({
  transfers,
  format,
  onToggle,
}: {
  transfers: Transfer[];
  format: PlanFormat;
  onToggle: (transfer: Transfer) => void;
}) => {
  const { t } = useTranslation();

  if (0 < transfers.length) {
    return (
      <section>
        <h2 className="type-heading">{t('fullPlan.payday.transfers')}</h2>
        <ul className="surface-card-flush mt-3.5 divide-y divide-border/40">
          {transfers.map((transfer) => (
            <PaydayRow
              key={transfer.id}
              title={titleOf(transfer, t)}
              description={describeTransfer(transfer, format, t)}
              amount={format(transfer.total)}
              isDone={transfer.isDone}
              onToggle={() => onToggle(transfer)}
            />
          ))}
        </ul>
      </section>
    );
  } else {
    return null;
  }
};

const titleOf = ({ source, items }: Transfer, t: TranslateFunction): string => {
  if (null === source) {
    return t('fullPlan.payday.into', { name: items[0].allocation.name });
  } else {
    return t('fullPlan.payday.to', { name: source.name });
  }
};

// The parts add up to the transfer, one part alone needs no amount.
const describeTransfer = (
  { source, items }: Transfer,
  format: PlanFormat,
  t: TranslateFunction,
): string => {
  if (null === source) {
    return t('fullPlan.payday.fromMain');
  } else if (1 === items.length) {
    return items[0].allocation.name;
  } else {
    return items
      .map((item) => `${item.allocation.name} ${format(amountOf(item))}`)
      .join(', ');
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

const Stays = ({ amount, format }: { amount: number; format: PlanFormat }) => {
  const { t } = useTranslation();

  if (0 < amount) {
    return (
      <p className="flex flex-wrap gap-x-4 px-4 text-sm text-muted-foreground">
        <span className="min-w-0 flex-[1_1_9rem]">
          {t('fullPlan.payday.stays')}
        </span>
        <span className="ml-auto shrink-0 font-[650] tabular-nums text-foreground">
          {format(amount)}
        </span>
      </p>
    );
  } else {
    return null;
  }
};

const PaydayAction = ({
  isWaiting,
  onConfirm,
}: {
  isWaiting: boolean;
  onConfirm: () => void;
}) => {
  const { t } = useTranslation();

  if (isWaiting) {
    return (
      <Button type="button" onClick={onConfirm} className={ACTION}>
        {t('fullPlan.payday.confirmAll')}
      </Button>
    );
  } else {
    return (
      <Button asChild variant="secondary" className={ACTION}>
        <Link to="/plan" viewTransition>
          {t('fullPlan.payday.back')}
        </Link>
      </Button>
    );
  }
};

const ACTION =
  'h-auto min-h-12 w-full rounded-[1.5rem] text-center text-base font-[650] whitespace-normal';
