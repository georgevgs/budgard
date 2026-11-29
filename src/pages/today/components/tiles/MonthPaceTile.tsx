import { useTranslation } from 'react-i18next';
import { cn } from '@/constants/utils';
import type { DailyPace, PaceDay } from '@/pages/today/hooks/useDailyPace';
import { BentoTile, TileLabel } from '@/common/components/bento';
import type { TranslateFunction } from '@/constants/translate';

type MonthPaceTileProps = {
  pace: DailyPace;
  /** False without a budget, when no day can be over or under anything. */
  hasAllowance: boolean;
  isWide: boolean;
};

// The last seven days, one bar each: ink for a day that stayed under the
// allowance, a short grey stub for one that did not. The good days carry the
// weight, so the tile reads as a streak to keep rather than a list of
// failures, and no day is ever painted in a warning colour.
export const MonthPaceTile = ({
  pace,
  hasAllowance,
  isWide,
}: MonthPaceTileProps) => {
  const { t } = useTranslation();
  const underCount = countUnder(pace.days, hasAllowance);

  return (
    <BentoTile
      isWide={isWide}
      to="/trends"
      ariaLabel={describeAria(underCount, pace.days.length, hasAllowance, t)}
      className="flex flex-col p-4.5"
    >
      <TileLabel>{t('today.tiles.monthPace')}</TileLabel>
      <PaceFigure
        underCount={underCount}
        total={pace.days.length}
        hasAllowance={hasAllowance}
      />
      <div aria-hidden="true" className="mt-2.5 flex h-3.5 items-end gap-1">
        {pace.days.map((day) => (
          <span
            key={day.date}
            className={cn(
              'flex-1 rounded-[4px]',
              getBarClassName(isUnder(day, hasAllowance)),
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
  hasAllowance,
}: {
  underCount: number;
  total: number;
  hasAllowance: boolean;
}) => {
  const { t } = useTranslation();

  if (hasAllowance) {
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

const isUnder = (day: PaceDay, hasAllowance: boolean): boolean =>
  hasAllowance && false === day.isOverPace;

const countUnder = (days: PaceDay[], hasAllowance: boolean): number =>
  days.filter((day) => isUnder(day, hasAllowance)).length;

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
  hasAllowance: boolean,
  t: TranslateFunction,
): string => {
  if (hasAllowance) {
    return t('today.tile.underAllowanceAria', { count: underCount, total });
  } else {
    return `${t('today.tiles.monthPace')}: ${t('today.tile.noBudgetYet')}`;
  }
};
