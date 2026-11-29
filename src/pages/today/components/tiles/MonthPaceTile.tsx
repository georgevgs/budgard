import { useTranslation } from 'react-i18next';
import { cn } from '@/constants/utils';
import type { DailyPace, PaceDay } from '@/pages/today/hooks/useDailyPace';
import { BentoTile, TileLabel } from '@/common/components/bento';
import type { TranslateFunction } from '@/constants/translate';

type MonthPaceTileProps = {
  pace: DailyPace;
  /** False without a budget, when no day can be over or under anything. */
  hasBudget: boolean;
  isWide: boolean;
};

// The last seven days, one bar each: ink for a day that stayed under the
// allowance, a short grey stub for one that did not. The good days carry the
// weight, so the tile reads as a streak to keep rather than a list of
// failures, and no day is ever painted in a warning colour.
export const MonthPaceTile = ({
  pace,
  hasBudget,
  isWide,
}: MonthPaceTileProps) => {
  const { t } = useTranslation();
  const underCount = countUnder(pace.days, hasBudget);

  return (
    <BentoTile
      isWide={isWide}
      to="/trends"
      ariaLabel={describeAria(underCount, pace.days.length, hasBudget, t)}
      className="flex flex-col p-4.5"
    >
      <TileLabel>{t('today.tiles.monthPace')}</TileLabel>
      <PaceFigure
        underCount={underCount}
        total={pace.days.length}
        hasBudget={hasBudget}
      />
      <div aria-hidden="true" className="mt-2.5 flex h-3.5 items-end gap-1">
        {pace.days.map((day) => (
          <span
            key={day.date}
            className={cn(
              'flex-1 rounded-[4px]',
              getBarClassName(isUnder(day, hasBudget)),
            )}
          />
        ))}
      </div>
    </BentoTile>
  );
};

const PaceFigure = ({
  underCount,
  total,
  hasBudget,
}: {
  underCount: number;
  total: number;
  hasBudget: boolean;
}) => {
  const { t } = useTranslation();

  if (hasBudget) {
    return (
      <p className="mt-3.5 type-figure">
        {t('today.tile.underAllowanceDays', { count: underCount, total })}
      </p>
    );
  } else {
    return (
      <p className="mt-3.5 text-[0.8125rem] leading-snug text-muted-foreground">
        {t('today.tile.noBudgetYet')}
      </p>
    );
  }
};

const isUnder = (day: PaceDay, hasBudget: boolean): boolean =>
  hasBudget && false === day.isOverPace;

const countUnder = (days: PaceDay[], hasBudget: boolean): number =>
  days.filter((day) => isUnder(day, hasBudget)).length;

const getBarClassName = (isUnderAllowance: boolean): string => {
  if (isUnderAllowance) {
    return 'h-full bg-foreground';
  } else {
    return 'h-[45%] bg-muted';
  }
};

const describeAria = (
  underCount: number,
  total: number,
  hasBudget: boolean,
  t: TranslateFunction,
): string => {
  if (hasBudget) {
    return t('today.tile.underAllowanceAria', { count: underCount, total });
  } else {
    return `${t('today.tiles.monthPace')}: ${t('today.tile.noBudgetYet')}`;
  }
};
