import Pencil from 'lucide-react/dist/esm/icons/pencil';
import { format as formatDate } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { PlanFormat } from '@/common/hooks/usePlanFormat';
import type { PlanMonth } from '@/constants/budgetPlan';
import { parseIsoDate } from '@/constants/dates';
import { cn } from '@/constants/utils';
import IncomeBar from '@/pages/plan/components/IncomeBar/IncomeBar';
import {
  listParts,
  PART_FILLS,
  type SetAsideId,
} from '@/pages/plan/utils/incomeParts';
import { listGroups } from '@/pages/plan/utils/planGroups';
import { leftOrOver } from '@/pages/plan/utils/rowFacts';

export type SumLine = 'income' | SetAsideId;

type MonthSumProps = {
  month: PlanMonth;
  format: PlanFormat;
  /** A line was tapped to change it. */
  onEdit: (line: SumLine) => void;
};

// The whole plan as one subtraction, read from top to bottom. The setup ends
// on it and Plan opens with it.
const MonthSum = ({ month, format, onEdit }: MonthSumProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const groups = listGroups(month);
  const { total } = month.toSpend;

  return (
    <div>
      <ul className="-mx-2">
        <SumRow
          fillClassName="invisible"
          name={t('fullPlan.sum.income')}
          amount={format(month.incomeReceived + month.incomeExpected)}
          onEdit={() => onEdit('income')}
        />
        {listParts(groups).map((part) => (
          <SumRow
            key={part.id}
            fillClassName={PART_FILLS[part.id]}
            name={t(`fullPlan.groups.${part.id}.name`)}
            amount={`− ${format(part.planned)}`}
            onEdit={() => onEdit(part.id)}
          />
        ))}
      </ul>
      <div className="mt-3 border-t border-border pt-4">
        <p className="flex flex-wrap justify-between gap-x-3 text-sm font-semibold">
          <span>{t(`fullPlan.sum.${resultOf(total)}`)}</span>
          <span className="font-normal text-muted-foreground">
            {formatDate(parseIsoDate(month.month), 'LLLL', {
              locale: dateLocale,
            })}
          </span>
        </p>
        <p
          aria-live="polite"
          className="mt-1.5 type-figure-xl text-[length:min(2.75rem,12vw)] whitespace-nowrap"
        >
          {format(Math.abs(total))}
        </p>
        <div className="mt-4">
          <IncomeBar groups={groups} toSpend={total} />
        </div>
        <LeftNow isVisible={0 <= total} month={month} format={format} />
      </div>
    </div>
  );
};

export default MonthSum;

const resultOf = (total: number): 'toSpend' | 'over' => {
  if (0 > total) {
    return 'over';
  } else {
    return 'toSpend';
  }
};

const SumRow = ({
  fillClassName,
  name,
  amount,
  onEdit,
}: {
  fillClassName: string;
  name: string;
  amount: string;
  onEdit: () => void;
}) => {
  return (
    <li>
      <button
        type="button"
        onClick={onEdit}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span
          aria-hidden="true"
          className={cn('size-2.5 shrink-0 rounded-[30%]', fillClassName)}
        />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
          <span className="min-w-0 flex-[1_1_6rem] text-[0.9375rem]">
            {name}
          </span>
          <span className="ml-auto shrink-0 font-[650] tabular-nums">
            {amount}
          </span>
        </span>
        <Pencil
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </button>
    </li>
  );
};

const LeftNow = ({
  isVisible,
  month,
  format,
}: {
  isVisible: boolean;
  month: PlanMonth;
  format: PlanFormat;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <>
        <dl className="mt-4 flex flex-wrap gap-x-4 gap-y-3">
          {[month.toSpend, month.thisWeek].map(({ period, left }) => (
            <div key={period} className="flex flex-[1_1_7rem] flex-col">
              <dt className="text-xs text-muted-foreground">
                {t(`fullPlan.sum.${period}`)}
              </dt>
              <dd className="font-[650] tabular-nums">
                {leftOrOver(left, format, t)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          {t(`fullPlan.sum.today.${month.allowance.period}`)}
        </p>
      </>
    );
  } else {
    return null;
  }
};
